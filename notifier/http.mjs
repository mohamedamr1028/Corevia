// The notifier's web side, kept apart from WhatsApp so it can be tested without it.
import { createServer } from 'node:http'
import { timingSafeEqual } from 'node:crypto'

function same(a, b) {
  const left = Buffer.from(String(a || ''))
  const right = Buffer.from(String(b || ''))
  return right.length > 0 && left.length === right.length && timingSafeEqual(left, right)
}

/** `whatsapp` offers: connected(), qr() as an image address or '', and send(digits, text). */
export function createNotifier({ key, whatsapp }) {
  // One message at a time with a short gap, so WhatsApp never sees a burst.
  let chain = Promise.resolve()
  const inTurn = (work) => {
    const result = chain.then(work)
    chain = result.catch(() => {}).then(() => new Promise((done) => setTimeout(done, 1000)))
    return result
  }

  function reply(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(body))
  }

  return createServer((req, res) => {
    const path = (req.url || '/').split('?')[0]

    if (path === '/healthz') {
      reply(res, 200, { ok: true, connected: whatsapp.connected() })
      return
    }

    // The page with the QR code. The browser asks for a password: it is the shared key.
    if (path === '/qr' && req.method === 'GET') {
      const [kind, value] = String(req.headers.authorization || '').split(' ')
      const password = kind === 'Basic' ? Buffer.from(value || '', 'base64').toString('utf8').split(':').slice(1).join(':') : ''
      if (!same(password, key)) {
        res.writeHead(401, { 'WWW-Authenticate': 'Basic realm="Corevia notifier"' })
        res.end()
        return
      }
      const image = whatsapp.qr()
      const body = whatsapp.connected() ? 'WhatsApp is linked.' : image ? `<img src="${image}" width="320" alt="QR code">` : 'Waiting for a QR code…'
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="10"><title>Notifier</title>${body}`)
      return
    }

    if (path === '/api/notify' && req.method === 'POST') {
      if (!same(req.headers['x-notify-key'], key)) {
        reply(res, 401, { ok: false, error: 'Unauthorized' })
        return
      }
      let raw = ''
      req.on('data', (chunk) => {
        raw += chunk
        if (raw.length > 20000) req.destroy()
      })
      req.on('end', async () => {
        let digits = ''
        let text = ''
        try {
          const payload = JSON.parse(raw)
          digits = String(payload.phone || '').replace(/\D/g, '')
          text = String(payload.message || '').trim()
        } catch {
          /* answered below */
        }
        if (digits.length < 8 || digits.length > 15 || !text || text.length > 3000) {
          reply(res, 400, { ok: false, error: 'Invalid phone or message' })
          return
        }
        if (!whatsapp.connected()) {
          reply(res, 503, { ok: false, error: 'WhatsApp is not connected' })
          return
        }
        try {
          await inTurn(() => whatsapp.send(digits, text))
          reply(res, 200, { ok: true })
        } catch (error) {
          reply(res, error.permanent ? 400 : 502, { ok: false, error: error.message })
        }
      })
      return
    }

    reply(res, 404, { ok: false })
  })
}
