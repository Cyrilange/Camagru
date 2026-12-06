const router = require('../router')
const db = require('../database')
const { hashPassword } = require('../crypto-utils')
const { revokeUserSessions } = require('../session')
const { isAuth, validUsername, validEmail, validPassword, passwordError } = require('../middlewares/auth')

// PHP: PDOStatement::fetch(PDO::FETCH_ASSOC) and json_encode().
router.get('/api/user/load', isAuth, async (req, res) => {
    const [rows] = await db.execute(
        'SELECT username, email, notify_comments FROM users WHERE id = ?',
        [req.session.user.id]
    )
    if (!rows.length) return res.json({ error: 'User not found' }, 404)
    res.json(rows[0])
})

// Validate every supplied field before writing any change to the profile.
// PHP: filter_var(), preg_match() and PDOStatement::execute().
async function updateProfile(req, res) {
    const { username, email, password, notify_comments } = req.body
    if (username !== undefined && !validUsername(username))
        return res.json({ error: 'Invalid username' }, 400)
    if (email !== undefined && !validEmail(email))
        return res.json({ error: 'Invalid email address' }, 400)
    if (password !== undefined && !validPassword(password))
        return res.json({ error: passwordError }, 400)
    if (notify_comments !== undefined && typeof notify_comments !== 'boolean')
        return res.json({ error: 'Invalid notification preference' }, 400)

    const hash = password === undefined ? null : await hashPassword(password)
    const clearReset = password !== undefined || email !== undefined
    try {
        await db.execute(
            `UPDATE users SET username = COALESCE(?, username), email = COALESCE(?, email),
             password_hash = COALESCE(?, password_hash), notify_comments = COALESCE(?, notify_comments),
             reset_token = IF(?, NULL, reset_token),
             reset_token_expires = IF(?, NULL, reset_token_expires)
             WHERE id = ?`,
            [username ?? null, email ?? null, hash, notify_comments ?? null,
                clearReset, clearReset, req.session.user.id]
        )
        if (hash) revokeUserSessions(req.session.user.id, req.sessionId)
        res.json({ success: true })
    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY')
            return res.json({ error: 'Username or email already taken' }, 409)
        throw error
    }
}

router.patch('/api/user/me', isAuth, updateProfile)
router.put('/api/user/update', isAuth, updateProfile)
