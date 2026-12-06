const router = require('../router')
const db = require('../database')
const fs = require('fs/promises')
const crypto = require('crypto')
const sharp = require('sharp')
const path = require('path')
const { isAuth } = require('../middlewares/auth')
const { uploadSingle } = require('../multipart')

const uploads = path.resolve(__dirname, '../uploads')
const overlays = path.join(uploads, 'overlays')
const maxPixels = 16_000_000
const maxOverlays = 6
const upload = uploadSingle('image', 5 * 1024 * 1024)

// CSS filter matrices operate on sRGB channels. PHP equivalents are imagefilter()
// and per-pixel channel arithmetic with imagecolorat() and imagesetpixel().
const filters = new Map([
    ['none', image => image],
    ['grayscale(100%)', image => image.recomb(Array(3).fill([0.2126, 0.7152, 0.0722]))],
    ['sepia(100%)', image => image.recomb([[0.393, 0.769, 0.189], [0.349, 0.686, 0.168], [0.272, 0.534, 0.131]])],
    ['contrast(150%) brightness(110%)', image => image.linear([1.65, 1.65, 1.65], [-70.125, -70.125, -70.125])],
    ['hue-rotate(90deg)', image => image.recomb([[0, 0, 1], [0.356, 0.855, -0.211], [-0.574, 1.43, 0.144]])],
    ['invert(100%)', image => image.negate({ alpha: false })]
])

// Only regular PNG files shipped in the overlay directory can be selected.
// PHP: scandir(), is_file(), is_link(), preg_match() and sort().
async function listOverlays() {
    const entries = await fs.readdir(overlays, { withFileTypes: true })
    return entries.filter(entry => entry.isFile() && /^[\w-]+\.png$/.test(entry.name)).map(entry => entry.name).sort()
}

// PHP: scandir() and json_encode().
router.get('/api/editor/overlays', isAuth, async (req, res) => {
    res.json({ overlays: await listOverlays(), maxOverlays })
})

// PHP: getimagesizefromstring(), imagecreatefromstring(), imagecopyresampled(), imagecopy() and imagepng().
async function publishPhoto(req, res, requiresOverlay) {
    if (!req.file.length)
        return res.json({ error: 'An image is required' }, 400)

    // PHP: json_decode(), is_array(), array_unique() and in_array().
    let selected
    try {
        if (req.body.overlays !== undefined) selected = JSON.parse(req.body.overlays)
        else selected = req.body.overlay === undefined ? [] : [req.body.overlay]
    } catch {
        return res.json({ error: 'Invalid overlay list' }, 400)
    }

    if (!Array.isArray(selected) || selected.length > maxOverlays)
        return res.json({ error: `Select up to ${maxOverlays} overlays` }, 400)
    if (requiresOverlay && selected.length === 0)
        return res.json({ error: 'Select at least one layer to capture a photo.' }, 400)

    const filter = filters.get(req.body.filter ?? 'none')
    if (!filter) return res.json({ error: 'Invalid photo filter' }, 400)

    const available = await listOverlays()
    if (new Set(selected).size !== selected.length || selected.some(name => !available.includes(name)))
        return res.json({ error: 'Select valid, distinct overlays' }, 400)

    // Check decoded format and pixel count, orient the image, then render the overlay on the server.
    let rendered
    try {
        const base = sharp(req.file, { limitInputPixels: maxPixels, failOn: 'warning' })
        const metadata = await base.metadata()
        if (!['jpeg', 'png', 'webp'].includes(metadata.format) || (metadata.pages || 1) > 1)
            return res.json({ error: 'Choose a JPEG, PNG or WebP photo' }, 415)

        const resized = base.autoOrient().toColourspace('srgb')
            .resize({ width: 1200, height: 1200, fit: 'inside', withoutEnlargement: true })
        const { data, info } = await filter(resized).png().toBuffer({ resolveWithObject: true })
        // Apply layers from back to front in the same order as the live preview.
        const layers = []
        for (const name of selected) {
            const input = await sharp(path.join(overlays, name))
                .resize(info.width, info.height, { fit: 'fill' }).toBuffer()
            layers.push({ input })
        }
        rendered = layers.length ? await sharp(data).composite(layers).png().toBuffer() : data
    } catch {
        return res.json({ error: 'Invalid image or image dimensions exceed the limit' }, 400)
    }

    const name = `${crypto.randomBytes(16).toString('hex')}_result.png`
    const output = path.join(uploads, name)
    const filename = `/uploads/${name}`
    await fs.writeFile(output, rendered, { flag: 'wx' })
    try {
        await db.execute('INSERT INTO images (user_id, filename) VALUES (?, ?)', [req.session.user.id, filename])
    } catch (error) {
        await fs.unlink(output)
        throw error
    }
    res.json({ success: true, filename })
}

router.post('/api/editor/capture', isAuth, upload, (req, res) => publishPhoto(req, res, true))
router.post('/api/editor/upload', isAuth, upload, (req, res) => publishPhoto(req, res, false))

// PHP: PDO::beginTransaction(), PDO::commit(), PDO::rollBack(), basename() and unlink().
router.delete('/api/editor/:id', isAuth, async (req, res) => {
    const imageId = Number(req.params.id)
    if (!Number.isSafeInteger(imageId) || imageId < 1)
        return res.json({ error: 'Invalid image ID' }, 400)

    // Check ownership under the same row lock used by likes, then delete dependent rows atomically.
    const connection = await db.getConnection()
    let filename
    try {
        await connection.beginTransaction()
        const [rows] = await connection.execute('SELECT user_id, filename FROM images WHERE id = ? FOR UPDATE', [imageId])
        const image = rows[0]
        if (!image || image.user_id !== req.session.user.id) {
            await connection.rollback()
            return res.json({ error: image ? 'Not your image' : 'Image not found' }, image ? 403 : 404)
        }

        await connection.execute('DELETE FROM likes WHERE image_id = ?', [imageId])
        await connection.execute('DELETE FROM comments WHERE image_id = ?', [imageId])
        await connection.execute('DELETE FROM images WHERE id = ?', [imageId])
        await connection.commit()
        filename = image.filename
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }

    // Clean up after commit and accept the two URL formats stored by earlier versions.
    if (/^(?:\.\/|\/)uploads\/[\w-]+\.(?:png|jpe?g|webp)$/.test(filename)) {
        await fs.unlink(path.join(uploads, path.basename(filename))).catch(error => {
            if (error.code !== 'ENOENT') console.error('Unable to remove a deleted image:', error.code)
        })
    }
    res.json({ success: true })
})
