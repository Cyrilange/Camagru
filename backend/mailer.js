const nodemailer = require('nodemailer')

// A configured origin keeps mail links independent of incoming proxy and Host headers.
// PHP: getenv() and parse_url() to configure the origin used in email links.
const appUrl = new URL(process.env.APP_URL || 'http://localhost').origin
const from = process.env.SMTP_FROM || 'camagru@example.test'
const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'mail',
    port: Number(process.env.SMTP_PORT || 1025),
    secure: process.env.SMTP_PORT === '465',
    auth: process.env.SMTP_USER ? {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
    } : undefined,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000
})

// PHP: mail() with plain-text and HTML versions of the link.
function sendAccountLink(email, subject, label, url) {
    return transporter.sendMail({
        from, to: email, subject,
        text: `${label}: ${url}`,
        html: `<p><a href="${url}">${label}</a></p>`
    })
}

// PHP: mail() to send the verification link.
function sendVerification(email, token) {
    return sendAccountLink(
        email, 'Confirm your Camagru account', 'Confirm your account',
        `${appUrl}/api/auth/verify?token=${token}`
    )
}

// PHP: mail() to send the reset link.
function sendResetPassword(email, token) {
    return sendAccountLink(
        email, 'Reset your Camagru password', 'Choose a new password',
        `${appUrl}/forgot-password.html?token=${token}`
    )
}

// Plain-text mail keeps user comments out of HTML and preserves them verbatim.
// PHP: mail() with a plain-text body to notify the owner.
function sendCommentNotification(email, imageId, content) {
    return transporter.sendMail({
        from, to: email, subject: 'New comment on your Camagru photo',
        text: `Photo #${imageId} received a new comment:\n\n${content}`
    })
}

module.exports = { sendVerification, sendResetPassword, sendCommentNotification }
