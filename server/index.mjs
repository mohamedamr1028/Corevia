import { createReadStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { checkPassword, hashPasswords, mergeFor, viewFor } from './privacy.mjs'
import { notifyTaskChanges, sendDueReminders, staffPhones, useOutbox } from './notify.mjs'

const root = resolve(fileURLToPath(new URL('..', import.meta.url)))
const dist = join(root, 'dist')
const dataDir = resolve(process.env.DATA_DIR || join(process.cwd(), 'data'))

mkdirSync(dataDir, { recursive: true })
// PDFs added to tasks are kept as files next to the database, not inside the saved workspace.
const filesDir = join(dataDir, 'files')
mkdirSync(filesDir, { recursive: true })
const MAX_PDF = 10 * 1024 * 1024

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

useOutbox(db)

const readState = db.prepare('SELECT json, revision, data_version FROM app_state WHERE id = 1')
const writeState = db.prepare(`
  INSERT INTO app_state (id, json, revision, data_version) VALUES (1, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET json = excluded.json, revision = excluded.revision, data_version = excluded.data_version
`)

if (process.env.RAILWAY_ENVIRONMENT) {
  const cleared = db.prepare('DELETE FROM app_state WHERE data_version < ?').run(DATA_VERSION)
  if (cleared.changes) console.log('Cleared the previous live workspace')
}

// The secret that signs sign-in tokens. Set SESSION_SECRET on Railway to choose your own,
// otherwise one is created once and kept in the same database so it survives restarts and deploys.
db.exec('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)')
function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET
  const found = db.prepare("SELECT value FROM meta WHERE key = 'session_secret'").get()
  if (found) return found.value
  const created = randomBytes(32).toString('hex')
  db.prepare("INSERT INTO meta (key, value) VALUES ('session_secret', ?)").run(created)
  return created
}
const secret = sessionSecret()
const TOKEN_DAYS = 7

function sign(payload) {
  return createHmac('sha256', secret).update(payload).digest('base64url')
}

function issueToken(userId) {
  const payload = Buffer.from(JSON.stringify({ u: userId, e: Date.now() + TOKEN_DAYS * 86400000 })).toString('base64url')
  return `${payload}.${sign(payload)}`
}

/** The signed-in user for this request, or null. */
function authenticate(req, state) {
  const header = req.headers.authorization || ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  const [payload, mac] = token.split('.')
  if (!payload || !mac) return null
  const expected = Buffer.from(sign(payload))
  const given = Buffer.from(mac)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null
  try {
    const { u, e } = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    if (typeof e !== 'number' || e < Date.now()) return null
    const user = (state?.users || []).find((item) => item.id === u)
    return user && user.active ? user : null
  } catch {
    return null
  }
}

// A few wrong passwords in a row from one place slows that place down.
const attempts = new Map()
function tooMany(key) {
  const now = Date.now()
  const hits = (attempts.get(key) || []).filter((time) => now - time < 5 * 60000)
  attempts.set(key, hits)
  return hits.length >= 10
}
function noteFailure(key) {
  attempts.set(key, [...(attempts.get(key) || []), Date.now()])
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

function readBody(req, limit = 64 * 1024 * 1024) {
  return readBytes(req, limit).then((bytes) => bytes.toString('utf8'))
}

function readBytes(req, limit) {
  return new Promise((resolveBody, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > limit) {
        reject(new Error('too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => resolveBody(Buffer.concat(chunks)))
    req.on('error', reject)
  })
}

function addAudit(state, user, action, details) {
  const entry = { id: `au-${Date.now().toString(36)}${randomBytes(3).toString('hex')}`, userId: user.id, action, module: 'auth', details, createdAt: new Date().toISOString() }
  return { ...state, audit: [entry, ...(state.audit || [])].slice(0, 200) }
}

// Passwords that were saved as plain text before sign-in moved to the server are hashed once, now.
{
  const row = readState.get()
  if (row) {
    const { state, changed } = hashPasswords(JSON.parse(row.json))
    if (changed) {
      writeState.run(JSON.stringify(state), row.revision + 1, row.data_version)
      console.log('Hashed saved passwords')
    }
  }
}

// Roles whose screens were chosen before the advances screen existed get it, and the supplies screen, once.
{
  const row = readState.get()
  if (row) {
    const state = JSON.parse(row.json)
    if (state.settings && !state.settings.advancesScreenAdded) {
      const screenAccess = state.settings.screenAccess
        && Object.fromEntries(Object.entries(state.settings.screenAccess).map(([role, paths]) => [role, [...new Set([...paths, '/advances', '/supplies'])]]))
      state.settings = { ...state.settings, ...(screenAccess ? { screenAccess } : {}), advancesScreenAdded: true }
      writeState.run(JSON.stringify(state), row.revision + 1, row.data_version)
    }
  }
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

  // The sales bot asks which numbers are staff. Same shared key as the message sender.
  if (url === '/api/staff-numbers' && req.method === 'GET') {
    const expected = Buffer.from(process.env.WHATSAPP_NOTIFY_KEY || '')
    const given = Buffer.from(String(req.headers['x-notify-key'] || ''))
    if (!expected.length || expected.length !== given.length || !timingSafeEqual(expected, given)) {
      json(res, 401, { error: 'Unauthorized' })
      return
    }
    const row = readState.get()
    json(res, 200, { phones: row ? staffPhones(JSON.parse(row.json)) : [] })
    return
  }

  if (url === '/api/login' && req.method === 'POST') {
    void (async () => {
      try {
        const body = JSON.parse(await readBody(req, 1024 * 64))
        const email = String(body.email || '').trim().toLowerCase()
        const password = String(body.password || '')
        const row = readState.get()
        if (!row) {
          json(res, 409, { needsSeed: true })
          return
        }
        const key = `${req.headers['x-forwarded-for'] || req.socket.remoteAddress}|${email}`
        if (tooMany(key)) {
          json(res, 429, { error: 'Too many attempts. Wait a few minutes.' })
          return
        }
        let state = JSON.parse(row.json)
        const user = (state.users || []).find((item) => item.active && String(item.email).toLowerCase() === email && checkPassword(item.password, password))
        if (!user) {
          noteFailure(key)
          json(res, 401, { error: 'Invalid email or password' })
          return
        }
        state = addAudit(hashPasswords(state).state, user, 'LOGIN', `${user.name} signed in`)
        const revision = row.revision + 1
        writeState.run(JSON.stringify(state), revision, row.data_version)
        json(res, 200, { token: issueToken(user.id), me: user.id, revision, state: viewFor(state, user) })
      } catch {
        json(res, 400, { error: 'Bad request' })
      }
    })()
    return
  }

  if (url === '/api/logout' && req.method === 'POST') {
    const row = readState.get()
    const state = row ? JSON.parse(row.json) : null
    const user = authenticate(req, state)
    if (row && user) writeState.run(JSON.stringify(addAudit(state, user, 'LOGOUT', 'User signed out')), row.revision + 1, row.data_version)
    json(res, 200, {})
    return
  }

  if (url.startsWith('/api/state')) {
    const row = readState.get()
    const full = row ? JSON.parse(row.json) : null
    const user = full ? authenticate(req, full) : null

    if (req.method === 'GET') {
      if (!row) {
        json(res, 200, { state: null, revision: 0 })
        return
      }
      if (!user) {
        json(res, 401, { error: 'Sign in first' })
        return
      }
      const sinceParam = new URL(url, 'http://127.0.0.1').searchParams.get('since')
      const since = sinceParam === null ? null : Number(sinceParam)
      if (since !== null && Number.isFinite(since) && row.revision === since) {
        res.writeHead(204, { 'Cache-Control': 'no-store' })
        res.end()
        return
      }
      json(res, 200, { state: viewFor(full, user), revision: row.revision, me: user.id })
      return
    }

    if (req.method === 'PUT') {
      void (async () => {
        try {
          const payload = JSON.parse(await readBody(req))
          const revision = payload?.revision
          const nextState = payload?.state
          if (typeof revision !== 'number' || !nextState || typeof nextState !== 'object') {
            res.writeHead(400)
            res.end()
            return
          }
          // The very first save, on an empty database, plants the starting data. After that sign-in is required.
          if (!row) {
            const seeded = hashPasswords({ ...nextState, currentUserId: null }).state
            writeState.run(JSON.stringify(seeded), 1, DATA_VERSION)
            json(res, 200, { revision: 1 })
            return
          }
          if (!user) {
            json(res, 401, { error: 'Sign in first' })
            return
          }
          if (row.revision !== revision) {
            json(res, 409, { state: viewFor(full, user), revision: row.revision, me: user.id })
            return
          }
          const merged = mergeFor(full, nextState, user)
          const saved = row.revision + 1
          writeState.run(JSON.stringify(merged), saved, DATA_VERSION)
          // Tell workers about tasks that were just assigned to them. This never delays or fails the save.
          notifyTaskChanges(full, merged, user)
          json(res, 200, { revision: saved })
        } catch {
          res.writeHead(400)
          res.end()
        }
      })()
      return
    }

    res.writeHead(405)
    res.end()
    return
  }

  // PDFs on tasks. Only a signed-in person can add or open one.
  if (url === '/api/files' || url.startsWith('/api/files/')) {
    const row = readState.get()
    const user = row ? authenticate(req, JSON.parse(row.json)) : null
    if (!user) {
      json(res, 401, { error: 'Sign in first' })
      return
    }
    if (url === '/api/files' && req.method === 'POST') {
      void (async () => {
        try {
          const bytes = await readBytes(req, MAX_PDF)
          if (bytes.subarray(0, 5).toString('latin1') !== '%PDF-') {
            json(res, 415, { error: 'Only PDF files' })
            return
          }
          const id = randomBytes(16).toString('hex')
          writeFileSync(join(filesDir, `${id}.pdf`), bytes)
          json(res, 200, { id, size: bytes.length })
        } catch {
          if (!res.headersSent) json(res, 413, { error: 'Too large' })
        }
      })()
      return
    }
    const found = /^\/api\/files\/([a-f0-9]{32})$/.exec(url)
    const target = found ? join(filesDir, `${found[1]}.pdf`) : ''
    if (req.method === 'GET' && target && existsSync(target)) {
      res.writeHead(200, {
        'Content-Type': 'application/pdf',
        'Content-Length': statSync(target).size,
        'Content-Disposition': 'inline',
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      })
      createReadStream(target).pipe(res)
      return
    }
    send(res, 404, 'Not found')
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

// Every few minutes, remind workers whose open tasks are close to their due date. Which reminders went out is kept
// in the database so a restart or deploy does not send them twice.
function checkReminders() {
  try {
    const row = readState.get()
    if (!row) return
    const stored = db.prepare("SELECT value FROM meta WHERE key = 'reminders_sent'").get()
    const sent = new Set(stored ? JSON.parse(stored.value) : [])
    const before = sent.size
    sendDueReminders(JSON.parse(row.json), sent)
    // Keep only keys that can still matter (the list would otherwise grow for ever).
    const keys = [...sent].slice(-2000)
    if (sent.size !== before) db.prepare('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)').run('reminders_sent', JSON.stringify(keys))
  } catch (error) {
    console.warn(`Reminder check failed: ${error.message}`)
  }
}
setTimeout(checkReminders, 30 * 1000)
setInterval(checkReminders, 5 * 60 * 1000)

