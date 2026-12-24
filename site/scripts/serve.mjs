import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve } from 'node:path'

/** Serves dist with the headers from public/_headers, so a check on this PC meets the same policy as the live site. */
const dist = resolve(import.meta.dirname, '../dist')
const port = Number(process.env.PORT ?? 5312)
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.wasm': 'application/wasm', '.png': 'image/png', '.webp': 'image/webp' }
const policy = readFileSync(join(dist, '_headers'), 'utf8')
  // Git on Windows may have changed the line ends.
  .replaceAll('\r', '')
  .split('\n\n')[0]
  .split('\n')
  .slice(1)
  .map((l) => l.trim())
  .filter(Boolean)
  .map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()])

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^[\\/]+/, '')
  // /details is details.html, as on Cloudflare.
  const file = join(dist, !path ? 'index.html' : /^[a-z]+$/.test(path) ? `${path}.html` : path)
  if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end('not found')
  const size = statSync(file).size
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '')
  const [from, to] = range ? [Number(range[1]), range[2] ? Number(range[2]) : size - 1] : [0, size - 1]
  res.writeHead(range ? 206 : 200, {
    ...Object.fromEntries(policy),
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Content-Length': to - from + 1,
    'Accept-Ranges': 'bytes',
    ...(range && { 'Content-Range': `bytes ${from}-${to}/${size}` })
  })
  createReadStream(file, { start: from, end: to }).pipe(res)
}).listen(port, () => console.log(`http://localhost:${port}`))
