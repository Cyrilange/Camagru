const busboy = require('busboy')

// Buffer one bounded file in memory. The raw upload never enters the public uploads directory.
// PHP: $_FILES and $_POST, with UPLOAD_ERR_*, upload_max_filesize and post_max_size.
function uploadSingle(fieldName, maxSize) {
    // PHP: is_uploaded_file() and file_get_contents() to read a validated upload.
    return function upload(req, res, next) {
        if (!(req.headers['content-type'] || '').startsWith('multipart/form-data'))
            return res.json({ error: 'Expected a multipart image upload' }, 415)

        return new Promise((resolve) => {
            let parser
            try {
                parser = busboy({
                    headers: req.headers,
                    limits: { fileSize: maxSize, files: 1, fields: 2, fieldSize: 1024, parts: 4 }
                })
            } catch {
                resolve(res.json({ error: 'Invalid multipart upload' }, 400))
                return
            }

            const fields = Object.create(null)
            const chunks = []
            let status = 0

            parser.on('field', (name, value, info) => {
                if (info.valueTruncated) status = 400
                fields[name] = value
            })
            parser.on('file', (name, file) => {
                file.on('error', () => { status = 400 })
                if (name !== fieldName) {
                    status = 400
                    file.resume()
                    return
                }
                file.on('limit', () => { status = 413 })
                file.on('data', chunk => chunks.push(chunk))
            })
            for (const event of ['filesLimit', 'fieldsLimit', 'partsLimit']) {
                parser.on(event, () => { status = 400 })
            }
            parser.on('error', () => {
                resolve(res.json({ error: 'Invalid multipart upload' }, 400))
            })
            // Busboy can truncate oversized input, so check the limit events before using the buffer.
            parser.on('close', () => {
                if (res.writableEnded) return
                if (status) {
                    resolve(res.json({ error: status === 413 ? 'Image is too large' : 'Invalid upload fields' }, status))
                    return
                }
                req.body = fields
                req.file = Buffer.concat(chunks)
                resolve(next())
            })
            req.once('aborted', () => {
                parser.destroy()
                resolve()
            })
            req.pipe(parser)
        })
    }
}

module.exports = { uploadSingle }
