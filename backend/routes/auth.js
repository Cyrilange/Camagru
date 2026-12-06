const router = require('../router')
const db = require('../database')
const crypto = require('crypto')
const { hashPassword, verifyPassword } = require('../crypto-utils')
const { sendVerification, sendResetPassword } = require('../mailer')
const { revokeUserSessions } = require('../session')
const { validatePassword, isAuth, validUsername, validEmail } = require('../middlewares/auth')

// Store the verification token before handing the email to SMTP so the link is usable on arrival.
// PHP: preg_match(), random_bytes(), PDOStatement::execute() and mail().
router.post('/api/auth/register', validatePassword, async (req, res) => {
    const { username, email, password } = req.body

    if (!username || !email || !password)
        return res.json({ error: 'login, email and password are required' }, 400)

    if (!validEmail(email)) return res.json({ error: 'Invalid email address' }, 400)
    if (!validUsername(username))
        return res.json({ error: 'Username must be 3-20 chars, letters, numbers and _ only' }, 400)

    const accepted = { success: true, message: 'If registration is available, check your email to activate the account.' }
    try {
        const token = crypto.randomBytes(32).toString('hex')
        const password_hash = await hashPassword(password)

        const [result] = await db.execute(
            'INSERT INTO users (username, email, password_hash, verify_token, verify_token_expires) VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 1 DAY))',
            [username, email, password_hash, token]
        )

        try {
            await sendVerification(email, token)
        } catch {
            await db.execute('DELETE FROM users WHERE id = ? AND is_verified = 0', [result.insertId])
            return res.json({ error: 'Could not send verification email. Please try again.' }, 503)
        }

        res.json(accepted)
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY')
            return res.json(accepted)
        res.json({ error: 'Unable to complete the request' }, 500)
    }
})

// PHP: PDOStatement::fetch(), hash_equals() and session_regenerate_id().
router.post('/api/auth/login', async (req, res) => {
    const { username, email, password } = req.body
    const identifier = username ?? email
    // The browser form displays expected login failures as feedback. API callers still get the HTTP status.
    const rejectLogin = (error, status) => res.json(
        { success: false, error, status },
        req.headers['x-camagru-form'] === '1' ? 200 : status
    )

    if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier || !password)
        return rejectLogin('Username and password are required', 400)

    try {
        const [rows] = await db.execute('SELECT * FROM users WHERE username = ? OR email = ?', [identifier, identifier])
        const user = rows[0]

        // An unknown account still incurs the password verification cost.
        const dummyHash = `${'0'.repeat(32)}:${'0'.repeat(128)}`
        const valid = await verifyPassword(password, user?.password_hash?.includes(':') ? user.password_hash : dummyHash)
        if (!user || !valid)
            return rejectLogin('Invalid credentials', 401)
        if (!user.is_verified)
            return rejectLogin('Please verify your email first', 403)

        const sessionUser = { id: user.id, username: user.username, email: user.email }
        req.startSession({ user: sessionUser })

        res.json({ success: true, user: sessionUser })
    } catch (err) {
        res.json({ error: 'Unable to complete the request' }, 500)
    }
})

// Use one public response for known and unknown addresses.
// PHP: random_bytes(), PDOStatement::execute() and mail().
router.post('/api/auth/forgot-password', async (req, res) => {
    const { email } = req.body
    if (!validEmail(email))
        return res.json({ error: 'Invalid email address' }, 400)
    try {
        const token = crypto.randomBytes(32).toString('hex')
        const [rows] = await db.execute('SELECT * FROM users WHERE email = ?', [email])
        const user = rows[0]
        if (!user)
            return res.json({ success: true, message: 'If this email exists, a reset link was sent' })

        // A concurrent profile update must not leave the previous address with a valid reset link.
        const [result] = await db.execute(
            'UPDATE users SET reset_token = ?, reset_token_expires = DATE_ADD(NOW(), INTERVAL 1 HOUR) WHERE id = ? AND email = ?',
            [token, user.id, email]
        )
        if (result.affectedRows) {
            await sendResetPassword(user.email, token).catch(error => {
                console.error('Password reset email failed:', error.code || error.name)
            })
        }
        res.json({ success: true, message: 'If this email exists, a reset link was sent' })
    } catch (err) {
        res.json({ error: 'Unable to complete the request' }, 500)
    }
})

// PHP: session_destroy() and setcookie() with an expiry in the past.
router.post('/api/auth/logout', isAuth, (req, res) => {
    req.destroySession()
    res.json({ success: true, message: 'Logged out' })
})

// PHP: isset($_SESSION['user']), PDOStatement::fetch() and json_encode().
router.get('/api/auth/status', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    if (!req.session.user) return res.json({ user: null })
    const [rows] = await db.execute('SELECT username FROM users WHERE id = ?', [req.session.user.id])
    res.json({ user: rows[0] || null })
})

// PHP: session_start(), PDOStatement::fetch() and json_encode().
router.get('/api/auth/me', async (req, res) => {
    if (!req.session?.user)
        return res.json({ error: 'Not authenticated' }, 401)

    try {
        const [rows] = await db.execute('SELECT id, username, email FROM users WHERE id = ?', [req.session.user.id])
        const user = rows[0]
        if (!user)
            return res.json({ error: 'User not found' }, 404)
        res.json(user)
    } catch (err) {
        res.json({ error: 'Unable to complete the request' }, 500)
    }
})

// Consume the verification token in the same SQL statement that activates the account.
// PHP: preg_match(), PDOStatement::rowCount() and header('Location: ...').
router.get('/api/auth/verify', async (req, res) => {
    try {
        const token = req.query?.token
        if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))
            return res.json({ error: 'Invalid token' }, 400)
        const [result] = await db.execute(
            'UPDATE users SET is_verified = 1, verify_token = NULL, verify_token_expires = NULL WHERE verify_token = ? AND verify_token_expires > NOW()',
            [token]
        )
        if (!result.affectedRows)
            return res.json({ error: 'Invalid or expired token' }, 404)

        res.writeHead(302, { Location: '/login.html' })
        res.end()
    } catch (err) {
        res.json({ error: 'Unable to complete the request' }, 500)
    }
})

// The expiry and single-use check are atomic, including when two requests arrive together.
// PHP: Sodium scrypt, PDOStatement::execute() and PDOStatement::rowCount().
router.post('/api/auth/reset-password', validatePassword, async (req, res) => {
    const { token, password } = req.body

    if (!token || !password)
        return res.json({ error: 'missing token or password' }, 400)

    try {
        if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))
            return res.json({ error: 'Invalid token' }, 400)

        const [users] = await db.execute(
            'SELECT id FROM users WHERE reset_token = ? AND reset_token_expires > NOW()',
            [token]
        )
        if (!users.length)
            return res.json({ error: 'Invalid or expired token' }, 400)
        const userId = users[0].id
        const password_hash = await hashPassword(password)
        const [result] = await db.execute(
            'UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL WHERE id = ? AND reset_token = ? AND reset_token_expires > NOW()',
            [password_hash, userId, token]
        )
        if (!result.affectedRows)
            return res.json({ error: 'Invalid or expired token' }, 400)

        revokeUserSessions(userId)
        res.json({ success: true, message: 'Password updated' })
    } catch (err) {
        res.json({ error: 'Unable to complete the request' }, 500)
    }
})
