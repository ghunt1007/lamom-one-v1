import { describe, it, expect, vi, afterEach } from 'vitest'
import { generateKeyPairSync, createHmac } from 'node:crypto'
import worker from './daily-report.js'
import { quoteStatusLine, negLine, negQuoteTip, latestNegFor } from '../src/utils/customerSalesLines.js'

describe('customerSalesLines (v1.0.1929)', () => {
  it('quote status line', () => {
    expect(quoteStatusLine([{ status: 'sent', vehicleLabel: 'DEEPAL S07', createdDate: '2026-12-01' }, { status: 'rejected', createdDate: '2026-11-01' }])).toBe('🧾 ใบเสนอราคา DEEPAL S07: ส่งแล้ว รอลูกค้าตอบ · ออก 01/12/2569 (รวม 2 ใบ)')
    expect(quoteStatusLine([{ status: 'sent', bookingId: 'sheet', createdDate: '2026-12-01' }])).toContain('📝 ทำใบจองแล้ว')
    expect(quoteStatusLine([])).toBe('')
    expect(negLine(null)).toBe('')
    expect(negQuoteTip(null)).toBe('')
  })
})
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const SECRET = 'test-secret'
const env = {
  FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_SECRET: SECRET, LINE_CHANNEL_ACCESS_TOKEN: 'lt', ALLOWED_ORIGIN: 'https://app.test', LINE_TARGET_ID: 'OWNER',
  FIRESTORE_SERVICE_ACCOUNT_JSON: JSON.stringify({ client_email: 'sa@test', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }) }),
}
const S = v => ({ stringValue: v }), I = v => ({ integerValue: String(v) })
let calls, replies
function mock(quotes) {
  calls = []; replies = []
  vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
    const u = String(url), body = opt.body && typeof opt.body === 'string' && opt.body.startsWith('{') ? JSON.parse(opt.body) : null
    calls.push({ url: u, method: opt.method, body })
    const ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
    if (u.includes('/line_sales_targets/SELLER')) return ok({ fields: { name: S('เอ') } })
    if (u.includes('oauth2.googleapis.com/token')) return ok({ access_token: 'tok', expires_in: 3600 })
    if (u.includes('api.line.me/v2/bot/message/reply')) { replies.push(body.messages.map(m => m.text).join('\n')); return ok({}) }
    if (u.includes('api.line.me')) return ok({ totalUsage: 0, value: 1000 })
    if (u.endsWith(':runQuery')) { const col = body.structuredQuery.from[0].collectionId; return ok((quotes[col] || []).map(([id, f]) => ({ document: { name: `projects/p/databases/(default)/documents/${col}/${id}`, fields: f } }))) }
    if (opt.method === 'PATCH' || opt.method === 'POST') return ok({})
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  }))
}
async function say(text, userId = 'SELLER') {
  const raw = JSON.stringify({ events: [{ type: 'message', replyToken: 'r', source: { type: 'user', userId }, message: { type: 'text', text } }] })
  const sig = createHmac('sha256', SECRET).update(raw).digest('base64')
  const res = await worker.fetch(new Request('https://w.test/line/webhook', { method: 'POST', headers: { 'X-Line-Signature': sig, 'Content-Type': 'application/json' }, body: raw }), env)
  expect(res.status).toBe(200)
  return replies.at(-1) || ''
}
afterEach(() => vi.unstubAllGlobals())

describe('LINE หา <ลูกค้า> shows quote + discount', () => {
  it('one match', async () => {
    mock({
      customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0811111111'), stage: S('pp'), assignedTo: S('เอ') }]],
      quotations: [],
      price_negotiations: [['n1', { customer: S('วิภา'), model: S('S07'), discount: I(25000), status: S('approved'), sales: S('เอ'), date: S(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)) }]],
    })
    const r = await say('หา วิภา')
    expect(r).toContain('💰 ขอส่วนลด ฿25,000 (S07): ✅ อนุมัติแล้ว')
    expect(r).toContain('💡 ส่วนลดอนุมัติแล้วแต่ยังไม่ออกใบเสนอ — พิมพ์: ออกใบเสนอ วิภา S07')
  })
})

describe('LINE หา <ลูกค้า> finds quote by phone (v1.0.1955)', () => {
  it('quote without customerId', async () => {
    mock({
      customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0811111111'), stage: S('pp'), assignedTo: S('เอ') }]],
      quotations: [['q1', { phone: S('081-111-1111'), status: S('sent'), vehicleLabel: S('S07'), createdDate: S('2026-12-01') }], ['q2', { phone: S('0822222222'), status: S('draft'), vehicleLabel: S('S05'), createdDate: S('2026-12-03') }]],
      price_negotiations: [],
    })
    const r = await say('หา วิภา')
    expect(r).toContain('🧾 ใบเสนอราคา S07: ส่งแล้ว รอลูกค้าตอบ')
    expect(r).not.toContain('S05')
  })
})

describe('LINE หา <ลูกค้า> shows deposit check status (v1.0.2538)', () => {
  it('not yet sent to finance → hint to send the slip; verified → ✅', async () => {
    const cust = [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0811111111'), stage: S('booking'), assignedTo: S('เอ') }]]
    mock({ customers: cust, bookings: [['b1', { customerId: S('c1'), custName: S('วิภา ทดสอบ'), status: S('จอง'), bookingDeposit: I(5000), bookingDate: S('2026-12-10') }]] })
    expect(await say('หา วิภา')).toContain('💸 เงินจอง 5,000: ยังไม่แจ้งการเงินตรวจยอด — ส่งรูปสลิปโอนมาในแชตนี้')
    mock({ customers: cust, bookings: [['b1', { custName: S('วิภา ทดสอบ'), status: S('จอง'), bookingDeposit: I(5000), paymentVerifyStatus: S('ยืนยันแล้ว'), paymentVerifiedAt: S('2026-12-12') }]] })
    expect(await say('หา วิภา')).toContain('💸 เงินจอง 5,000: ✅ การเงินยืนยันแล้ว (12/12/2569)')
  })
})

describe('LINE หา <ลูกค้า> lists docs already received (v1.0.2543)', () => {
  it('shows saved AI docs of this customer', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0811111111'), stage: S('pp'), assignedTo: S('เอ') }]],
      ai_documents: [['a1', { category: S('customer_doc'), title: S('บัตรประชาชน'), status: S('saved'), savedTo: { mapValue: { fields: { customerId: S('c1') } } }, createdAt: S('2026-12-19T03:00:00Z') }]] })
    expect(await say('หา วิภา')).toContain('📂 เอกสารที่ได้แล้ว: 🪪 บัตรประชาชน')
  })
})
