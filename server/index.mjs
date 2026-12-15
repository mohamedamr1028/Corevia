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
const DATA_VERSION = 2

const columns = db.prepare('PRAGMA table_info(app_state)').all()
if (!columns.some((column) => column.name === 'revision')) {
  db.exec('ALTER TABLE app_state ADD COLUMN revision INTEGER NOT NULL DEFAULT 0')
}
if (!columns.some((column) => column.name === 'data_version')) {
  db.exec('ALTER TABLE app_state ADD COLUMN data_version INTEGER NOT NULL DEFAULT 0')
}

const readState = db.prepare('SELECT json, revision, data_version FROM app_state WHERE id = 1')
const writeState = db.prepare(`
  INSERT INTO app_state (id, json, revision, data_version) VALUES (1, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET json = excluded.json, revision = excluded.revision, data_version = excluded.data_version
`)

if (process.env.RAILWAY_ENVIRONMENT) {
  const cleared = db.prepare('DELETE FROM app_state WHERE data_version < ?').run(DATA_VERSION)
  if (cleared.changes) console.log('Cleared the previous live workspace')
}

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
      const sinceParam = new URL(url, 'http://127.0.0.1').searchParams.get('since')
      const since = sinceParam === null ? null : Number(sinceParam)
      if (row && since !== null && Number.isFinite(since) && row.revision === since) {
        res.writeHead(204, { 'Cache-Control': 'no-store' })
        res.end()
        return
      }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify({ state: row ? JSON.parse(row.json) : null, revision: row?.revision ?? 0 }))
      return
    }

    if (req.method === 'PUT') {
      const chunks = []
      req.on('data', (chunk) => chunks.push(chunk))
      req.on('end', () => {
        try {
          const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'))
          const revision = payload?.revision
          const nextState = payload?.state
          if (typeof revision !== 'number' || !nextState || typeof nextState !== 'object') {
            res.writeHead(400)
            res.end()
            return
          }
          const row = readState.get()
          const current = row?.revision ?? 0
          if (row && current !== revision) {
            res.writeHead(409, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
            res.end(JSON.stringify({ state: JSON.parse(row.json), revision: current }))
            return
          }
          const saved = current + 1
          writeState.run(JSON.stringify(nextState), saved, DATA_VERSION)
          res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
          res.end(JSON.stringify({ revision: saved }))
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
