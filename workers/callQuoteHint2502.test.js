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
    { const k = u.split('/documents/')[1]; if (!opt.method && data.__docs && k in data.__docs) return ok({ fields: data.__docs[k] }) }
    if (opt.method === 'PATCH' || opt.method === 'POST' || u.endsWith(':commit')) return ok({})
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


describe('LINE call result: interested with no quote → quote hint (v1.0.2502)', () => {
  const cust = [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('S05'), stage: S('lead') }]]
  const base = { __docs: { 'line_sales_targets/OWNER': { name: S('บี') } } }
  it('no quote → hint', async () => {
    mock({ ...base, customers: cust, followups: [], quotations: [] })
    const r = await say('โทรแล้ว วิภา สนใจ นัดพรุ่งนี้ บ่าย 2')
    expect(r).toContain('บันทึกผลโทร วิภา ทดสอบ')
    expect(r).toContain('📄 ยังไม่มีใบเสนอราคา — พิมพ์: ออกใบเสนอ วิภา S05')
  })
  it('has quote → no hint', async () => {
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    mock({ ...base, customers: cust, followups: [], quotations: [['Q1', { customerId: S('C1'), createdDate: S(today), status: S('sent') }]] })
    const r = await say('โทรแล้ว วิภา สนใจ นัดพรุ่งนี้ บ่าย 2')
    expect(r).toContain('บันทึกผลโทร')
    expect(r).not.toContain('ยังไม่มีใบเสนอราคา')
  })
})
