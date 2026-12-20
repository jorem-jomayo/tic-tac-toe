// Tiny static file server (no dependencies) for sharing the game through VS Code port forwarding.
//   node serve.js            -> http://localhost:8080
//   PORT=3000 node serve.js  -> custom port
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = parseInt(process.env.PORT || process.argv[2] || '8080', 10);
const ROOT = __dirname;
const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.ico': 'image/x-icon',
};

function send(res, status, body, extra) {
    res.writeHead(status, Object.assign({
        'Content-Type': 'text/plain; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
    }, extra));
    res.end(body);
}

const server = http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
        return send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
    }

    let urlPath;
    try { urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname); }
    catch (e) { return send(res, 400, 'Bad request'); }          // malformed %-encoding must not crash the server
    if (urlPath.includes('\0')) return send(res, 400, 'Bad request');
    if (urlPath === '/') urlPath = '/index.html';

    // The forwarded port may be Public, so only serve the game's own files:
    // known file types only, and nothing hidden (.git, .env, ...).
    const type = TYPES[path.extname(urlPath).toLowerCase()];
    if (!type || urlPath.split('/').some((segment) => segment.startsWith('.'))) return send(res, 404, 'Not found');

    const file = path.resolve(ROOT, '.' + urlPath);
    if (!file.startsWith(ROOT + path.sep)) return send(res, 403, 'Forbidden');   // no path traversal

    fs.readFile(file, (err, data) => {
        if (err) return send(res, 404, 'Not found');
        res.writeHead(200, {
            'Content-Type': type,
            'Cache-Control': 'no-cache',
            'X-Content-Type-Options': 'nosniff',
        });
        res.end(req.method === 'HEAD' ? undefined : data);
    });
});

server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.error(`Port ${PORT} is already in use. Close the other server, or pick another port: node serve.js 3000`);
    } else {
        console.error(err);
    }
    process.exit(1);
});

server.listen(PORT, () => {
    console.log(`tic tac toe running at http://localhost:${PORT}`);
    console.log(`In VS Code, forward port ${PORT} from the Ports panel and set its visibility to Public.`);
});
