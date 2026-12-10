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
afterEach(() => vi.unstubAllGlobals())

describe('LINE finance documents (v1.0.2076–2077)', () => {
  const data = { customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี'), occupation: S('ธุรกิจส่วนตัว/เจ้าของกิจการ') }], ['C2', { firstName: S('มานี'), lastName: S('ทดสอบ'), phone: S('0800000002'), assignedTo: S('บี') }]] }
  it('เอกสารไฟแนนซ์ เจ้าของกิจการ → list + customer bubble', async () => {
    mock(data)
    const r = await say('เอกสารไฟแนนซ์ เจ้าของกิจการ')
    expect(r).toContain('☐ หนังสือรับรองบริษัท')
    expect(r).toContain('สวัสดีครับ เอกสารที่ต้องเตรียม')
  })
  it('เอกสารไฟแนนซ์ วิภา → uses saved occupation + name', async () => {
    mock(data)
    const r = await say('เอกสารไฟแนนซ์ วิภา')
    expect(r).toContain('อาชีพ ธุรกิจส่วนตัว/เจ้าของกิจการ')
    expect(r).toContain('สวัสดีครับคุณวิภา')
    expect(r).toContain('Statement บัญชีกิจการ 6 เดือน')
  })
  it('customer without occupation → general list + hint', async () => {
    mock(data)
    const r = await say('เอกสารไฟแนนซ์ มานี')
    expect(r).toContain('ยังไม่ได้บันทึกอาชีพ')
    expect(r).toContain('สวัสดีครับคุณมานี')
  })
  it('unknown sender gets nothing special', async () => {
    mock(data)
    const r = await say('เอกสารไฟแนนซ์', 'STRANGER')
    expect(r).not.toContain('☐')
  })
})

describe('LINE set occupation (v1.0.2078)', () => {
  const data = { customers: [['C1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0800000001'), assignedTo: S('บี') }]] }
  it('วิภาทำงานบริษัท เงินเดือน 30000 → PATCH occupation + income', async () => {
    mock(data)
    const r = await say('วิภาทำงานบริษัท เงินเดือน 30000')
    expect(r).toContain('อาชีพ พนักงานบริษัทเอกชน')
    expect(r).toContain('รายได้ 30,000 บาท/เดือน')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/customers/C1'))
    expect(p.url).toContain('updateMask.fieldPaths=occupation')
    expect(p.body.fields.monthlyIncome.integerValue).toBe('30000')
    expect(calls.some(c => c.method === 'POST' && c.url.endsWith('/customer_notes'))).toBe(true)
  })
  it('วิภาเงินเดือน 25k → income only', async () => {
    mock(data)
    await say('วิภาเงินเดือน 25k')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/customers/C1'))
    expect(p.url).not.toContain('fieldPaths=occupation')
    expect(p.body.fields.monthlyIncome.integerValue).toBe('25000')
  })
})
