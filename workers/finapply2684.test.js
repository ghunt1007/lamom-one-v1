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


describe('LINE ยื่นไฟแนนซ์ ติ๊กเอกสารที่ AI อ่านแล้ว (v1.0.2684)', () => {
  const M = f => ({ mapValue: { fields: f } })
  const cust = [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), interestedModel: S('S07'), occupation: S('พนักงานบริษัทเอกชน') }]]
  const docs = [
    ['d1', { category: S('customer_doc'), title: S('บัตรประชาชน วิภา'), summary: S('สำเนาบัตร'), status: S('saved'), savedTo: M({ customerId: S('C1') }) }],
    ['d2', { category: S('customer_doc'), title: S('สลิปเงินเดือน'), summary: S(''), status: S('saved'), savedTo: M({ customerId: S('C1') }) }],
    ['d3', { category: S('customer_doc'), title: S('ทะเบียนบ้าน คนอื่น'), status: S('saved'), savedTo: M({ customerId: S('C9') }) }],
  ]
  const base = { __docs: { 'line_sales_targets/OWNER': { name: S('บี') } }, customers: cust, finance_applications: [], finance_banks: [] }
  it('ติ๊กให้ + ขอเฉพาะที่ขาด', async () => {
    mock({ ...base, ai_documents: docs })
    const r = await say('ยื่นไฟแนนซ์ วิภา')
    const post = calls.find(c => c.method === 'POST' && c.url.endsWith('/finance_applications'))
    expect(post, r).toBeTruthy()
    const got = post.body.fields.documents.arrayValue.values.map(v => v.stringValue)
    expect(got).toContain('บัตรประชาชน'); expect(got.some(d => /สลิป/.test(d))).toBe(true); expect(got).not.toContain('ทะเบียนบ้าน')
    expect(r).toContain('✅ ติ๊กเอกสารที่ส่งให้ AI อ่านแล้ว'); expect(r).toContain('ยังขาด')
  })
  it('ไม่มีเอกสาร → เหมือนเดิม', async () => {
    mock({ ...base, ai_documents: [] })
    const r = await say('ยื่นไฟแนนซ์ วิภา')
    const post = calls.find(c => c.method === 'POST' && c.url.endsWith('/finance_applications'))
    expect(post.body.fields.documents.arrayValue.values).toEqual([])
    expect(r).toContain('📄 เอกสาร')
  })
})

describe('LINE "วิภาขาดเอกสารอะไร" ยังไม่มีใบยื่น → จากเอกสารที่ AI อ่าน (v1.0.2704)', () => {
  const M = f => ({ mapValue: { fields: f } })
  const cust = [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), occupation: S('พนักงานบริษัทเอกชน') }]]
  const docs = [['d1', { category: S('customer_doc'), title: S('บัตรประชาชน วิภา'), summary: S('สำเนาบัตร'), status: S('saved'), savedTo: M({ customerId: S('C1') }) }]]
  const base = { __docs: { 'line_sales_targets/OWNER': { name: S('บี') } }, customers: cust, finance_applications: [], finance_banks: [] }
  it('บอกที่ได้แล้ว + ที่ขาด', async () => {
    mock({ ...base, ai_documents: docs })
    const r = await say('วิภาขาดเอกสารอะไร')
    expect(r).toContain('📥 จากเอกสารที่ส่งให้ AI อ่านเข้าแฟ้มแล้ว 1 ไฟล์'); expect(r).toContain('✅ บัตรประชาชน'); expect(r).toContain('⏳ ยังขาด')
  })
  it('ไม่มีเอกสาร → ข้อความเดิม', async () => {
    mock({ ...base, ai_documents: [] })
    const r = await say('วิภาขาดเอกสารอะไร')
    expect(r).toContain('ยังไม่มีใบยื่นไฟแนนซ์ของ'); expect(r).not.toContain('📥')
  })
})
