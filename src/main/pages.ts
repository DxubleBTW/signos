import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'

/** Serves the app's own pages and test clips. Nothing else on disk can be reached. */

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.task': 'application/octet-stream',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime'
}

export const CSP = [
  "default-src 'none'",
  // WebAssembly runs the hand tracking. It does not allow eval.
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  'media-src blob: mediastream:',
  "connect-src 'self' https://api.sign-speak.com signos-clip:",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'"
].join('; ')

const notFound = () => new Response(null, { status: 404 })

export async function servePage(root: string, url: string): Promise<Response> {
  const { pathname } = new URL(url)
  let path: string
  try {
    path = normalize(join(root, decodeURIComponent(pathname)))
  } catch {
    return notFound()
  }
  const type = TYPES[extname(path)]
  if (!path.startsWith(normalize(root) + sep) || !type) return notFound()
  try {
    return new Response(new Uint8Array(await readFile(path)), {
      headers: { 'content-type': type, 'content-security-policy': CSP, 'x-content-type-options': 'nosniff' }
    })
  } catch {
    return notFound()
  }
}

export async function serveClip(path: string | null): Promise<Response> {
  const type = path && TYPES[extname(path).toLowerCase()]
  if (!type?.startsWith('video/')) return notFound()
  try {
    return new Response(new Uint8Array(await readFile(path!)), { headers: { 'content-type': type, 'access-control-allow-origin': '*' } })
  } catch {
    return notFound()
  }
}
