// PHP: getenv() in a container, or parse_ini_file() for a local configuration file.
try {
    process.loadEnvFile()
} catch (error) {
    if (error.code !== 'ENOENT') throw error
}
require('./routes/gallery')
require('./routes/auth')
require('./routes/user')
require('./routes/editor')
const http = require('http')
const db = require('./database')
const { handleRequest } = require('./router')
const { sessionMiddleware } = require('./session')

// The custom header also protects legacy browsers that omit Origin and ignore SameSite.
const appUrl = new URL(process.env.APP_URL || 'http://localhost')
if (!['http:', 'https:'].includes(appUrl.protocol)) throw new Error('APP_URL must use HTTP or HTTPS')
const appOrigin = appUrl.origin
// PHP: Built-in php -S server, request via $_SERVER, response via header().
const server = http.createServer(async (req, res) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) &&
        (req.headers['x-camagru-request'] !== '1' ||
         req.headers['sec-fetch-site'] === 'cross-site' ||
         (req.headers.origin && req.headers.origin !== appOrigin))) {
        res.writeHead(403, { 'Content-Type': 'application/json' })
        return res.end(JSON.stringify({ error: 'Cross-origin request rejected' }))
    }

    try {
        await sessionMiddleware(req, res, () => handleRequest(req, res))
    } catch (error) {
        if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Unable to complete the request' }))
    }
})

// Existing installations may predate verification expiry. Update the schema before serving requests.
// PHP: PDO::exec() to initialize the schema before serving requests.
async function start() {
    await db.execute('ALTER TABLE users ADD COLUMN IF NOT EXISTS verify_token_expires DATETIME DEFAULT NULL')
    await db.execute(`UPDATE users SET verify_token_expires = DATE_ADD(NOW(), INTERVAL 1 DAY)
                      WHERE verify_token IS NOT NULL AND verify_token_expires IS NULL`)
    server.listen(Number(process.env.PORT || 3000))
}

start().catch(error => {
    console.error('Camagru startup failed:', error.code || error.message)
    process.exit(1)
})
