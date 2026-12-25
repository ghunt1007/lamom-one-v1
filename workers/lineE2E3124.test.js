// (v1.0.3124) LINE ตอบคำถามรอบ 3120–3123
import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker from './daily-report.js'

const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 'test-secret'
const env = {
  FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER',
  FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
}
const S = v => ({ stringValue: v }), I = v => ({ integerValue: String(v) })
const doc = (col, id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields } })
let calls, replies
function mock(data) {
  calls = []; replies = []
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    calls.push({ url: u, method: opt.method, body })
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body.messages.map(m => m.text).join('\n')); return ok({}) }
    if (u.includes('api.line.me')) return ok({ totalUsage: 0, value: 1000 })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((data[col] || []).map(([id, f]) => doc(col, id, f))) }
    if (opt.method === 'PATCH' || u.endsWith(':commit')) return ok({})
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }))
}
async function say(text, userId = 'OWNER') {
  const raw = JSON.stringify({ events: [{ type: 'message', replyToken: 'r', source: { type: 'user', userId }, message: { type: 'text', text } }] })
  const sig = createHmac('sha256', SECRET).update(raw).digest('base64')
  const res = await worker.fetch(new Request('https://w.test/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': sig, 'Content-Type': 'application/json' }, body: raw }), env)
  expect(res.status).toBe(200)
  return replies.at(-1) || ''
}
afterEach(() => vi.unstubAllGlobals())
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
describe('LINE answers for v1.0.3120–3123', () => {
  it('which ad brought the most leads', async () => {
    mock({ customers: [
      ['c1', { firstName: S('ก'), fbAdName: S('S07 ผ่อนสบาย'), createdAt: S(today + 'T03:00:00Z'), bookingId: S('b1') }],
      ['c2', { firstName: S('ข'), fbAdName: S('S07 ผ่อนสบาย'), createdAt: S(today + 'T03:00:00Z') }],
      ['c3', { firstName: S('ค'), utmCampaign: S('line-dec'), createdAt: S(today + 'T03:00:00Z') }],
    ] })
    const r = await say('โพสต์ไหนได้ลีดเยอะสุด')
    expect(r).toContain('S07 ผ่อนสบาย — ลีด 2 · จองแล้ว 1')
  })
  it('missing documents with no finance application lists docs by occupation', async () => {
    mock({ customers: [['c1', { firstName: S('มาลี'), lastName: S('ใจงาม'), phone: S('0812345678'), occupation: S('เกษตรกร') }]] })
    const r = await say('มาลีขาดเอกสารอะไร')
    expect(r).toContain('เอกสารที่ต้องเตรียม (เกษตรกร)')
    expect(r).toContain('☐ บัตรประชาชน')
  })
})
