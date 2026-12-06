const crypto = require('crypto')

const sessions = new Map()
const sessionDuration = 8 * 60 * 60 * 1000
const secure = new URL(process.env.APP_URL || 'http://localhost').protocol === 'https:'
const attributes = `HttpOnly; Path=/; SameSite=Lax${secure ? '; Secure' : ''}`

// PHP: Delete the stored sessions for this user, keeping the session that changed the profile.
function revokeUserSessions(userId, keepId) {
    for (const [id, session] of sessions) {
        if (id !== keepId && session.data.user.id === userId) sessions.delete(id)
    }
}

// PHP: session.gc_maxlifetime and session_gc() to collect expired sessions.
setInterval(() => {
    const now = Date.now()
    for (const [id, session] of sessions) {
        if (session.expires <= now) sessions.delete(id)
    }
}, 60_000).unref()

// The browser gets an opaque identifier. The user record and expiry stay in server memory.
// PHP: session_start(), session_set_cookie_params() and the $_SESSION array.
function sessionMiddleware(req, res, next) {
    const id = (req.headers.cookie || '').match(/(?:^|;\s*)session_id=([a-f0-9]{64})(?:;|$)/)?.[1]
    const session = sessions.get(id)
    req.session = session?.expires > Date.now() ? session.data : {}
    req.sessionId = id

    // Always replace the previous ID on login, even if it already referred to a valid session.
    // PHP: session_regenerate_id(true) and assigning to $_SESSION.
    req.startSession = (data) => {
        sessions.delete(id)
        const newId = crypto.randomBytes(32).toString('hex')
        sessions.set(newId, { data, expires: Date.now() + sessionDuration })
        res.setHeader('Set-Cookie', `session_id=${newId}; ${attributes}; Max-Age=${sessionDuration / 1000}`)
    }

    // PHP: session_destroy() and removing the cookie with setcookie().
    req.destroySession = () => {
        sessions.delete(id)
        res.setHeader('Set-Cookie', `session_id=; ${attributes}; Max-Age=0`)
    }

    return next()
}

module.exports = { sessionMiddleware, revokeUserSessions }
