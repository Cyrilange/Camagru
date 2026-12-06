// Server routes use the session cookie to identify the user, independently of the page controls.
// PHP: session_start(), then isset($_SESSION['user']).
function isAuth(req, res, next) {
    if (!req.session?.user)
        return res.json({ error: 'Not authenticated' }, 401)
    return next()
}

// Registration and recovery share the same password policy as profile updates.
// PHP: preg_match(), http_response_code() and json_encode().
function validatePassword(req, res, next) {
    const { password } = req.body
    if (!validPassword(password))
        return res.json({ error: passwordError }, 400)
    return next()
}

const passwordError = 'Password must have 8–30 chars, 1 uppercase, 1 number and 1 special character'

// PHP: is_string() and preg_match().
function validPassword(password) {
    const passwordRegex = /^(?=.*[A-Z])(?=.*[0-9])(?=.*[^a-zA-Z0-9]).{8,30}$/
    return typeof password === 'string' && passwordRegex.test(password)
}

// PHP: is_string() and preg_match().
function validUsername(username) {
    return typeof username === 'string' && /^[a-zA-Z0-9_]{3,20}$/.test(username)
}

// PHP: filter_var($email, FILTER_VALIDATE_EMAIL) for syntax validation.
function validEmail(email) {
    if (typeof email !== 'string' || email.length > 254) return false
    const parts = email.split('@')
    if (parts.length !== 2 || parts[0].length > 64) return false
    const atom = /^[a-zA-Z0-9!#$%&'*+/=?^_`{|}~-]+$/
    const label = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/
    const domain = parts[1].split('.')
    return parts[0].split('.').every(word => atom.test(word)) &&
        domain.length > 1 && domain.every(word => label.test(word))
}

module.exports = { isAuth, validatePassword, validPassword, validUsername, validEmail, passwordError }
