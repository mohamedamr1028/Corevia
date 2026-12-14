import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const dist = join(root, 'dist')
const dataDir = resolve(process.env.DATA_DIR || join(process.cwd(), 'data'))

mkdirSync(dataDir, { recursive: true })

const db = new DatabaseSync(join(dataDir, 'corevia.db'))
db.exec(`
  CREATE TABLE IF NOT EXISTS app_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    json TEXT NOT NULL
  )
`)

const readState = db.prepare('SELECT json FROM app_state WHERE id = 1')
const writeState = db.prepare(`
  INSERT INTO app_state (id, json) VALUES (1, ?)
  ON CONFLICT(id) DO UPDATE SET json = excluded.json
`)

const mime = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
}

function send(res, status, body, type = 'text/plain; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type })
  res.end(body)
}

function fileFor(urlPath) {
  let pathname = '/'
  try {
    pathname = decodeURIComponent(new URL(urlPath, 'http://corevia.local').pathname)
  } catch {
    return null
  }
  const relative = normalize(pathname).replace(/^[/\\]+/, '')
  const target = resolve(dist, relative)
  if (target !== dist && !target.startsWith(dist + sep)) return null
  if (existsSync(target) && statSync(target).isFile()) return target
  return null
}

function serveApp(req, res) {
  const index = join(dist, 'index.html')
  if (!existsSync(index)) {
    send(res, 404, 'Not found')
    return
  }
  const file = fileFor(req.url || '/') || index
  const type = mime[extname(file)] || 'application/octet-stream'
  res.writeHead(200, {
    'Content-Type': type,
    'Cache-Control': file === index ? 'no-cache' : 'public, max-age=31536000, immutable',
  })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  createReadStream(file).pipe(res)
}

const server = createServer((req, res) => {
  const url = req.url || '/'

  if (url.startsWith('/api/state')) {
    if (req.method === 'GET') {
      const row = readState.get()
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ state: row ? JSON.parse(row.json) : null }))
      return
    }

    if (req.method === 'PUT') {
      const chunks = []
      req.on('data', (chunk) => chunks.push(chunk))
      req.on('end', () => {
        try {
          const body = Buffer.concat(chunks).toString('utf8')
          JSON.parse(body)
          writeState.run(body)
          res.writeHead(204)
          res.end()
        } catch {
          res.writeHead(400)
          res.end()
        }
      })
      return
    }

    res.writeHead(405)
    res.end()
    return
  }

  if (url.startsWith('/api/')) {
    send(res, 404, 'Not found')
    return
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    send(res, 405, 'Method not allowed')
    return
  }

  serveApp(req, res)
})

const port = Number(process.env.PORT || 3001)
const host = process.env.HOST || (process.env.PORT ? '0.0.0.0' : '127.0.0.1')

server.listen(port, host, () => {
  console.log(`Corevia ready at http://${host}:${port}`)
})
