const routes = {
    GET: [],
    POST: [],
    PUT: [],
    PATCH: [],
    DELETE: []
}

// Compile the path once and keep the parameter names for requests that match.
// PHP: preg_replace_callback() to compile route parameters.
function addRoute(method, path, middlewares, handler) {
    const paramNames = []
    const pattern = path.replace(/:([^/]+)/g, (_, name) => {
        paramNames.push(name)
        return '([^/]+)'
    })
    const regex = new RegExp(`^${pattern}$`)

    routes[method].push({ regex, paramNames, middlewares, handler })
}

// PHP: $_SERVER['REQUEST_METHOD'] for GET.
function get(path, ...fns) {
    addRoute('GET', path, fns.slice(0, -1), fns[fns.length - 1])
}
// PHP: $_SERVER['REQUEST_METHOD'] for POST.
function post(path, ...fns) {
    addRoute('POST', path, fns.slice(0, -1), fns[fns.length - 1])
}
// PHP: $_SERVER['REQUEST_METHOD'] for PUT.
function put(path, ...fns) {
    addRoute('PUT', path, fns.slice(0, -1), fns[fns.length - 1])
}
// PHP: $_SERVER['REQUEST_METHOD'] for PATCH.
function patch(path, ...fns) {
    addRoute('PATCH', path, fns.slice(0, -1), fns[fns.length - 1])
}
// PHP: $_SERVER['REQUEST_METHOD'] for DELETE.
function del(path, ...fns) {
    addRoute('DELETE', path, fns.slice(0, -1), fns[fns.length - 1])
}

// PHP: http_response_code(), header() and json_encode().
function sendJson(res, status, data) {
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(data))
}

// Drain the request while keeping only the allowed amount in memory.
// PHP: fopen('php://input'), fread() and json_decode().
async function parseJsonBody(req) {
    const contentType = req.headers['content-type'] || ''
    if (!contentType.startsWith('application/json')) return {}
    const chunks = []
    let size = 0
    for await (const chunk of req) {
        size += chunk.length
        if (size <= 64 * 1024) chunks.push(chunk)
    }
    if (size > 64 * 1024) throw Object.assign(new Error('Request too large'), { status: 413 })
    try {
        const body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
        if (body && typeof body === 'object' && !Array.isArray(body)) return body
    } catch {}
    throw Object.assign(new Error('Invalid JSON body'), { status: 400 })
}

// PHP: parse_url(), parse_str(), preg_match() and invoking the matching callback.
async function handleRequest(req, res) {
    if (!req.url.startsWith('/') || req.url.startsWith('//'))
        return sendJson(res, 400, { error: 'Invalid request URL' })
    const parsed = new URL(req.url, 'http://localhost')
    const pathname = parsed.pathname

    res.json = (data, status = 200) => sendJson(res, status, data)
    res.status = (code) => {
        res.statusCode = code
        return res
    }

    req.query = Object.fromEntries(parsed.searchParams)

    const methodRoutes = routes[req.method] || []

    for (const route of methodRoutes) {
        const match = pathname.match(route.regex)
        if (!match) continue

        req.params = {}
        route.paramNames.forEach((name, i) => {
            req.params[name] = match[i + 1]
        })

        const isMultipart = (req.headers['content-type'] || '').includes('multipart/form-data')
        if (!isMultipart) {
            try {
                req.body = await parseJsonBody(req)
            } catch (error) {
                return sendJson(res, error.status || 400, { error: error.status ? error.message : 'Invalid request body' })
            }
        }

        let i = 0
        const chain = [...route.middlewares, route.handler]

        // Each middleware can end the response or return next() to run the next handler.
        // PHP: A closure and call_user_func() to run the next handler.
        const next = async (err) => {
            if (err) {
                return sendJson(res, 500, { error: 'Unable to complete the request' })
            }
            const fn = chain[i++]
            if (!fn) return
            try {
                await fn(req, res, next)
            } catch (e) {
                sendJson(res, 500, { error: 'Unable to complete the request' })
            }
        }

        return next()
    }

    sendJson(res, 404, { error: 'Not found' })
}

module.exports = { get, post, put, patch, delete: del, handleRequest }