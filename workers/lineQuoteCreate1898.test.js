import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker, { parseLineCommand } from './daily-report.js'
import { parseQuoteCreate, quoteRecordFromLine } from '../src/utils/quoteLineCmd.js'

describe('parseQuoteCreate (v1.0.1898)', () => {
  it('parses', () => {
    expect(parseQuoteCreate('ออกใบเสนอ สมชาย S07')).toEqual({ words: 'สมชาย S07', discount: 0, downPct: null, months: null })
    expect(parseQuoteCreate('ออกใบเสนอราคา คุณสมชาย ใจดี S07 ลด 2หมื่น ดาวน์ 20% 72 งวด')).toEqual({ words: 'สมชาย ใจดี S07', discount: 20000, downPct: 20, months: 72 })
    expect(parseQuoteCreate('ออกใบเสนอ สมชาย')).toEqual({ bad: true })
    expect(parseQuoteCreate('ใบเสนอราคาค้างกี่ใบ')).toBe(null)
    expect(parseLineCommand('ทำใบเสนอ สมชาย S07')).toMatchObject({ type: 'quotecreate' })
  })
  it('record math matches the app', () => {
    const r = quoteRecordFromLine({ name: 'สมชาย', v: { brand: 'DEEPAL', model: 'S07', variant: 'Pro', price: 1000000 }, discount: 20000, downPct: 20, months: 60, rate: 3, sales: 'เอ', today: '2026-12-06', validUntil: '2027-01-05' })
    expect(r.finalPrice).toBe(982900)
    expect(r.downPayment).toBe(197000)
    expect(r.monthlyPayment).toBe(Math.round(785900 * 1.15 / 60))
    expect(r.status).toBe('draft')
    expect(quoteRecordFromLine({ name: 'x', v: { price: 1000000 }, discount: 200000, rate: 3, today: 'd' })).toBe(null)
  })
})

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
    if (u.includes('/line_sales_targets/SELLER')) return ok({ fields: { name: S('เอ') } })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body.messages.map(m => m.text).join('\n')); return ok({}) }
    if (u.includes('api.line.me')) return ok({ totalUsage: 0, value: 1000 })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((data[col] || []).map(([id, f]) => doc(col, id, f))) }
    if (opt.method === 'POST' && u.includes('/quotations?documentId=')) return ok({})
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

describe('LINE ออกใบเสนอ (v1.0.1898)', () => {
  it('creates a draft quote for own customer', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0811111111'), assignedTo: S('เอ'), companyId: S('co1') }]] })
    const r = await say('ออกใบเสนอ วิภา S07 ดาวน์ 20% 72 งวด', 'SELLER')
    const post = calls.find(c => c.method === 'POST' && c.url.includes('/quotations?documentId='))
    if (!post) console.log(r)
    expect(post).toBeTruthy()
    expect(post.body.fields.customerId.stringValue).toBe('c1')
    expect(post.body.fields.salesperson.stringValue).toBe('เอ')
    expect(post.body.fields.status.stringValue).toBe('draft')
    expect(r).toContain('✅ ออกใบเสนอราคาแล้ว (ร่าง): วิภา ทดสอบ')
    expect(r).toContain('เรียนคุณวิภา ใบเสนอราคา')
    expect(r).toContain('https://app.test/crm/quotation?open=')
  })
})
