const router = require('../router')
const db = require('../database')
const { isAuth } = require('../middlewares/auth')
const { sendCommentNotification } = require('../mailer');


// The ID breaks ties when several photographs share the same creation timestamp.
// PHP: filter_var(), PDOStatement::execute(), fetchAll() and json_encode().
router.get('/api/gallery', async (req, res) => {
    try {
        const page = Math.min(1_000_000, Math.max(1, parseInt(req.query.page, 10) || 1));
        const limit = Math.min(50, Math.max(5, parseInt(req.query.limit, 10) || 5));
        const offset = (page - 1) * limit;

        const [countRows] = await db.execute('SELECT COUNT(*) as total FROM images');

        const total = countRows?.[0]?.total || 0;

        const [rows] = await db.execute(`
            SELECT 
                images.id,
                images.filename,
                images.created_at,
                users.username,
                EXISTS (SELECT 1 FROM likes WHERE likes.image_id = images.id AND likes.user_id = ?) AS liked_by_me,
                (SELECT COUNT(*) FROM likes WHERE likes.image_id = images.id) AS likes,
                (SELECT COUNT(*) FROM comments WHERE comments.image_id = images.id) AS comments
            FROM images
            JOIN users ON users.id = images.user_id
            ORDER BY images.created_at DESC, images.id DESC
            LIMIT ? OFFSET ?
        `, [req.session.user?.id ?? null, limit, offset]);

        res.setHeader('Cache-Control', 'no-store');
        res.json({ images: rows, total });
    } catch (err) {
        res.json({ error: 'Unable to load gallery' }, 500);
    }
});

// PHP: PDOStatement::execute(), fetchAll() and json_encode().
router.get('/api/gallery/:id/comments', async (req, res) => {
    const imageId = Number(req.params.id)
    if (!Number.isSafeInteger(imageId) || imageId < 1)
        return res.json({ error: 'Invalid image ID' }, 400)
    try {
        const [rows] = await db.execute(`
            SELECT comments.content, comments.created_at, users.username
            FROM comments
            JOIN users ON users.id = comments.user_id
            WHERE comments.image_id = ?
            ORDER BY comments.created_at ASC
        `, [imageId]);
        res.json(rows);
    } catch (err) {
        res.json({ error: 'Unable to load gallery' }, 500);
    }
});

// PHP: session_start(), PDOStatement::execute() and fetchAll().
router.get('/api/gallery/me', isAuth, async (req, res) => {
    try {
        const userId = req.session?.user?.id;

        if (!userId) {
            return res.json({ error: "unauthorized" }, 401);
        }

        const page = Math.min(1_000_000, Math.max(1, parseInt(req.query.page, 10) || 1));
        const limit = Math.min(50, Math.max(5, parseInt(req.query.limit, 10) || 5));
        const offset = (page - 1) * limit;

        const [countRows] = await db.execute(
            'SELECT COUNT(*) as total FROM images WHERE user_id = ?',
            [userId]
        );

        const total = countRows?.[0]?.total || 0;

        const [rows] = await db.execute(`
            SELECT 
                images.id,
                images.filename,
                images.created_at,
                users.username,
                (SELECT COUNT(*) FROM likes WHERE likes.image_id = images.id) AS likes,
                (SELECT COUNT(*) FROM comments WHERE comments.image_id = images.id) AS comments
            FROM images
            JOIN users ON users.id = images.user_id
            WHERE images.user_id = ?
            ORDER BY images.created_at DESC, images.id DESC
            LIMIT ? OFFSET ?
        `, [userId, limit, offset]);

        return res.json({ images: rows, total });

    } catch (err) {
        return res.json({ error: "server error" }, 500);
    }
});

// Lock the photo so concurrent toggles and deletion see a consistent state.
// PHP: PDO::beginTransaction(), PDOStatement::rowCount() and PDO::commit().
router.post('/api/gallery/:id/like', isAuth, async (req, res) => {
    const imageId = Number(req.params.id)
    if (!Number.isSafeInteger(imageId) || imageId < 1)
        return res.json({ error: 'Invalid image ID' }, 400)

    const userId = req.session.user.id
    const connection = await db.getConnection()
    try {
        await connection.beginTransaction()
        const [images] = await connection.execute('SELECT id FROM images WHERE id = ? FOR UPDATE', [imageId])
        if (!images.length) {
            await connection.rollback()
            return res.json({ error: 'Image not found' }, 404)
        }

        const [removed] = await connection.execute(
            'DELETE FROM likes WHERE user_id = ? AND image_id = ?', [userId, imageId]
        )
        if (!removed.affectedRows) {
            await connection.execute('INSERT INTO likes (user_id, image_id) VALUES (?, ?)', [userId, imageId])
        }
        await connection.commit()
        res.json({ success: true, message: removed.affectedRows ? 'like deleted' : 'like added' })
    } catch (error) {
        await connection.rollback()
        throw error
    } finally {
        connection.release()
    }
})

// PHP: trim(), PDOStatement::execute() and mail().
router.post('/api/gallery/:id/comment', isAuth, async (req, res) => {
    const imageId = Number(req.params.id)
    const userId = req.session.user.id
    const content = typeof req.body?.content === 'string' ? req.body.content.trim() : ''
    if (!Number.isSafeInteger(imageId) || imageId < 1)
        return res.json({ error: 'Invalid image ID' }, 400)
    if (!content || content.length > 2000)
        return res.json({ error: 'Comments must contain 1–2000 characters' }, 400)

    const [owners] = await db.execute(
        'SELECT users.email, users.notify_comments FROM images JOIN users ON users.id = images.user_id WHERE images.id = ?',
        [imageId]
    )
    if (!owners.length) return res.json({ error: 'Image not found' }, 404)

    try {
        await db.execute('INSERT INTO comments (user_id, image_id, content) VALUES (?, ?, ?)', [userId, imageId, content])
    } catch (error) {
        if (error.code === 'ER_NO_REFERENCED_ROW_2')
            return res.json({ error: 'Image not found' }, 404)
        throw error
    }

    // The comment is already committed. A mail failure must not invite the client to resubmit it.
    if (owners[0].notify_comments) {
        sendCommentNotification(owners[0].email, imageId, content).catch(error => {
            console.error('Comment notification failed:', error.code || error.name)
        })
    }
    res.json({ success: true, message: 'comment added' })
})
