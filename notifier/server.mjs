// Sends Corevia-Factory's staff messages from a WhatsApp number, as one more linked device.
// It only sends. It has no handler for incoming messages, so it never reads or answers anyone.
//
// Variables: NOTIFY_API_KEY (required, the same value as WHATSAPP_NOTIFY_KEY on the Factory),
// DATA_DIR (where the WhatsApp login is kept, a volume on Railway), PORT.
import { mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import makeWASocket, { DisconnectReason, fetchLatestWaWebVersion, useMultiFileAuthState } from '@whiskeysockets/baileys'
import QRCode from 'qrcode'
import { createNotifier } from './http.mjs'

const key = process.env.NOTIFY_API_KEY
if (!key) {
  console.error('Set NOTIFY_API_KEY first.')
  process.exit(1)
}
const authDir = join(resolve(process.env.DATA_DIR || 'data'), 'auth')

let socket = null
let open = false
let qrImage = ''
// WhatsApp may ask for a message again if a phone could not read it the first time.
const recent = new Map()

async function connect() {
  mkdirSync(authDir, { recursive: true })
  const { state, saveCreds } = await useMultiFileAuthState(authDir)
  const { version } = await fetchLatestWaWebVersion().catch(() => ({}))
  socket = makeWASocket({
    ...(version ? { version } : {}),
    auth: state,
    browser: ['Corevia Notifier', 'Chrome', '1.0.0'],
    // Staying "offline" keeps notifications coming to the phone that owns this number.
    markOnlineOnConnect: false,
    syncFullHistory: false,
    shouldSyncHistoryMessage: () => false,
    getMessage: async (id) => recent.get(id.id),
  })
  socket.ev.on('creds.update', saveCreds)
  socket.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      qrImage = await QRCode.toDataURL(qr)
      console.log('A new QR code is ready. Open /qr to link WhatsApp.')
    }
    if (connection === 'open') {
      open = true
      qrImage = ''
      console.log('WhatsApp connected')
    }
    if (connection === 'close') {
      open = false
      const status = lastDisconnect?.error?.output?.statusCode
      if (status === DisconnectReason.loggedOut) {
        console.warn('WhatsApp unlinked this service. A new QR code is needed.')
        rmSync(authDir, { recursive: true, force: true })
      }
      // 440 means another connection took this session over, so give it longer.
      setTimeout(start, status === 440 ? 15000 : 3000)
    }
  })
}

function start() {
  connect().catch((error) => {
    console.warn(`Could not connect: ${error.message}`)
    setTimeout(start, 10000)
  })
}

const whatsapp = {
  connected: () => open,
  qr: () => qrImage,
  async send(digits, text) {
    const [found] = (await socket.onWhatsApp(`${digits}@s.whatsapp.net`)) ?? []
    if (!found?.exists) throw Object.assign(new Error('This number is not on WhatsApp'), { permanent: true })
    const sent = await socket.sendMessage(found.jid, { text })
    if (sent?.key?.id) {
      recent.set(sent.key.id, sent.message)
      if (recent.size > 200) recent.delete(recent.keys().next().value)
    }
  },
}

const port = Number(process.env.PORT || 3002)
createNotifier({ key, whatsapp }).listen(port, () => {
  console.log(`Notifier listening on ${port}`)
  start()
})
