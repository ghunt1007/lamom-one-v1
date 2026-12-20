import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker from './daily-report.js'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 'test-secret'
const env = {
  FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER',
  FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
}
const S = v => ({ stringValue: String(v) })
const doc = (col, id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields } })
let replies
function mock(data) {
  replies = []
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body.messages.map(m => m.text).join('\n')); return ok({}) }
    if (u.includes('api.line.me')) return ok({ totalUsage: 0, value: 1000 })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((data[col] || []).map(([id, f]) => doc(col, id, f))) }
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }))
}
async function say(text, userId = 'OWNER') {
  const raw = JSON.stringify({ events: [{ type: 'message', replyToken: 'r', source: { type: 'user', userId }, message: { type: 'text', text } }] })
  const sig = createHmac('sha256', SECRET).update(raw).digest('base64')
  await worker.fetch(new Request('https://w.test/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': sig, 'Content-Type': 'application/json' }, body: raw }), env)
  return replies.at(-1) || ''
}
afterEach(() => vi.unstubAllGlobals())

describe('LINE โปรใกล้หมด lists quotes to close (v1.0.2478)', () => {
  it('owner sees quotes whose campaign ends within 7 days', async () => {
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    const end = new Date(Date.parse(today) + 3 * 864e5).toISOString().slice(0, 10)
    const far = new Date(Date.parse(today) + 30 * 864e5).toISOString().slice(0, 10)
    mock({ quotations: [['q1', { customerName: S('วิภา'), status: S('sent'), vehicleLabel: S('DEEPAL S07'), validUntil: S(far), promoUntil: S(end), salesperson: S('เอ'), createdDate: S(today) }]] })
    const r = await say('โปรใกล้หมด')
    expect(r).toContain('👥 ใบเสนอที่แคมเปญจะหมดใน 7 วัน')
    expect(r).toContain('วิภา')
    expect(r).toContain('อีก 3 วัน')
  })
})
