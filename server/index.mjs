import { createServer } from 'node:http'
import { mkdirSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

mkdirSync('data', { recursive: true })

const db = new DatabaseSync('data/corevia.db')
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

const server = createServer((req, res) => {
  if (!req.url?.startsWith('/api/state')) {
    res.writeHead(404)
    res.end()
    return
  }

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
})

server.listen(3001, '127.0.0.1', () => {
  console.log('Corevia database ready at http://127.0.0.1:3001')
})
