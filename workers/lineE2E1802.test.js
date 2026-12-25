// (v1.0.1802) เจ้าของอนุมัติ OT / คืนเงิน ใน LINE ด้วยรหัส — webhook ครบวงจร (รูปแบบเดียวกับ lineE2E1793)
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

describe('LINE approve other requests by code (v1.0.1802)', () => {
  const data = {
    overtime_records: [['Ot77kAA', { staff: S('ซี'), hours: I(3), date: S('2026-12-05'), status: S('pending') }]],
    refund_requests: [['Rf55xBB', { customer: S('ลูกค้าเทส'), type: S('คืนมัดจำ'), amount: I(5000), requestedBy: S('บี'), status: S('pending') }]],
  }
  it('รออนุมัติ lists OT + refund with codes', async () => {
    mock(data)
    const r = await say('รออนุมัติ')
    expect(r).toContain('อนุมัติ ot77k')
    expect(r).toContain('อนุมัติ rf55x')
  })
  it('อนุมัติ OT → PATCH status + approvedBy', async () => {
    mock(data)
    expect(await say('อนุมัติ ot77k')).toContain('✅ อนุมัติOT 3 ชม.')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/overtime_records/Ot77kAA'))
    expect(p.body.fields.status.stringValue).toBe('approved')
  })
  it('ไม่อนุมัติคืนเงิน', async () => {
    mock(data)
    expect(await say('ไม่อนุมัติ rf55x')).toContain('❌ ไม่อนุมัติคืนมัดจำ ฿5,000')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('/refund_requests/Rf55xBB'))).toBe(true)
  })
})

describe('LINE ตารางวันนี้ (v1.0.1812)', () => {
  it('owner gets whole-shop agenda', async () => {
    const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
    mock({ test_drives: [['t1', { date: S(today), time: S('10:30'), customerName: S('เอ'), model: S('L07'), staff: S('วิภา') }]] })
    expect(await say('ตารางวันนี้')).toContain('10:30 🚙 เอ · L07 · วิภา')
  })
})

describe('LINE ขอส่วนลด (v1.0.1821)', () => {
  it('registered seller creates a pending discount request', async () => {
    mock({ users: [['m1', { role: S('manager'), displayName: S('ผจก') }]], customers: [['c7', { firstName: S('สมชาย'), lastName: S('ใจดี'), phone: S('0811112222'), assignedTo: S('เอ') }], ['c8', { firstName: S('สมชาย'), assignedTo: S('บี') }]] })
    const SELLER = 'SELLER'
    // seller registration lookup
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : String(url).includes('/price_negotiations?documentId=') ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt)))
    const r = await say('ขอส่วนลด สมชาย S07 30000', SELLER)
    expect(r).toContain('📤 ส่งขออนุมัติส่วนลดแล้ว: สมชาย')
    const post = calls.find(c => c.method === 'POST' && c.url.includes('/price_negotiations?documentId='))
    expect(post.body.fields.status.stringValue).toBe('pending')
    expect(post.body.fields.sales.stringValue).toBe('เอ')
    expect(calls.some(c => c.url.endsWith(':commit') && JSON.stringify(c.body).includes('apprRef'))).toBe(true)
    // (v1.0.1994) ชื่อตรงกับลูกค้าของเซลส์คนเดียว → ผูก customerId + เบอร์
    expect(post.body.fields.customerId.stringValue).toBe('c7')
    expect(post.body.fields.phone.stringValue).toBe('0811112222')
  })
})

describe('LINE ขอลา (v1.0.1822)', () => {
  it('registered staff files a leave request', async () => {
    mock({ staff: [['s1', { firstName: S('สมศรี'), lastName: S('ใจดี'), nickname: S('เอ'), uid: S('u7') }]], users: [['h1', { role: S('hr'), displayName: S('HR') }]] })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : String(url).includes('/leave_requests?documentId=') ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt)))
    const r = await say('ขอลาป่วย วันนี้ ไม่สบาย', 'SELLER')
    expect(r).toContain('📤 ยื่นใบลาแล้ว: สมศรี ใจดี · ลาป่วย')
    expect(r).toMatch(/📊 .*เหลือ 30 จาก 30 วัน \(รออนุมัติ 1\)/) // (v1.0.3047)
    const post = calls.find(c => c.url.includes('/leave_requests?documentId='))
    expect(post.body.fields.byUid.stringValue).toBe('u7')
    expect(post.body.fields.status.stringValue).toBe('pending')
  })
})

describe('LINE ขอ OT (v1.0.1824)', () => {
  it('registered staff requests OT with hourly rate from salary', async () => {
    mock({ staff: [['s1', { firstName: S('สมศรี'), lastName: S('ใจดี'), nickname: S('เอ'), uid: S('u7'), dept: S('ขาย') }]], staff_salaries: [['s1', { salary: { integerValue: '24000' } }]], users: [['h1', { role: S('hr'), displayName: S('HR') }]] })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : String(url).includes('/overtime_records?documentId=') ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt)))
    const r = await say('ขอ OT วันนี้ 2 ชม. เคลียร์งานส่งรถ', 'SELLER')
    expect(r).toContain('📤 ขอ OT แล้ว: สมศรี ใจดี · 2 ชม.')
    const post = calls.find(c => c.url.includes('/overtime_records?documentId='))
    expect(post.body.fields.hourlyRate.integerValue ?? post.body.fields.hourlyRate.doubleValue).toEqual(expect.anything())
    expect(Number(post.body.fields.hourlyRate.integerValue ?? post.body.fields.hourlyRate.doubleValue)).toBe(100)
    expect(post.body.fields.status.stringValue).toBe('pending')
  })
})

describe('LINE ขอเบิก (v1.0.1827)', () => {
  it('registered staff files an expense claim', async () => {
    mock({ staff: [['s1', { firstName: S('สมศรี'), lastName: S('ใจดี'), nickname: S('เอ'), uid: S('u7') }]], users: [['f1', { role: S('finance'), displayName: S('FIN') }]] })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : String(url).includes('/expense_claims?documentId=') ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt)))
    const r = await say('ขอเบิกค่าน้ำมัน 500 ไปส่งรถลูกค้า', 'SELLER')
    expect(r).toContain('📤 ส่งเบิกแล้ว: สมศรี ใจดี · ค่าน้ำมัน ฿500')
    const post = calls.find(c => c.url.includes('/expense_claims?documentId='))
    expect(post.body.fields.cat.stringValue).toBe('fuel')
    expect(post.body.fields.status.stringValue).toBe('pending')
  })
})

describe('LINE ลีดใหม่ (v1.0.1831)', () => {
  const route = () => { const orig = globalThis.fetch; vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : String(url).includes('/customers?documentId=') ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt))) }
  it('seller adds a lead with follow-ups', async () => {
    mock({ customers: [['c1', { firstName: S('เก่า'), phone: S('0899999999'), assignedTo: S('บี') }]] })
    route()
    const r = await say('ลีดใหม่ สมชาย 081-234-5678 hot', 'SELLER')
    expect(r).toContain('✅ เพิ่มลีดแล้ว: สมชาย · 0812345678')
    expect(r).toContain('นัดติดตาม 3 ครั้ง')
    const post = calls.find(c => c.url.includes('/customers?documentId='))
    expect(post.body.fields.assignedTo.stringValue).toBe('เอ')
    expect(post.body.fields.stage.stringValue).toBe('pp')
    expect(post.body.fields.temperature.stringValue).toBe('hot')
    expect(calls.some(c => c.url.endsWith(':commit') && JSON.stringify(c.body).includes('ติดตาม Lead ใหม่'))).toBe(true)
  })
  it('LINE-only lead gets a first-message bubble (v1.0.1872)', async () => {
    mock({ customers: [] })
    route()
    const r = await say('ลีดใหม่ วิภา @wipa99 S07', 'SELLER')
    expect(r).toContain('✅ เพิ่มลีดแล้ว: วิภา')
    expect(r).toContain('สวัสดีครับคุณวิภา ผมเอ ขอบคุณที่สนใจ S07')
  })
  it('duplicate phone is not added', async () => {
    mock({ customers: [['c1', { firstName: S('เก่า'), phone: S('0812345678'), assignedTo: S('บี') }]] })
    route()
    const r = await say('ลีดใหม่ สมชาย 0812345678', 'SELLER')
    expect(r).toContain('มีอยู่แล้ว: เก่า (ผู้ดูแล บี)')
    expect(calls.some(c => c.url.includes('/customers?documentId='))).toBe(false)
  })
})

describe('LINE นัดทดลองขับ (v1.0.1832)', () => {
  const route = () => { const orig = globalThis.fetch; vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : (String(url).endsWith('/test_drives') && opt.method === 'POST') ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt))) }
  it('books for own customer and refuses a clash', async () => {
    mock({ customers: [['c1', { firstName: S('สมชาย'), lastName: S('ใจดี'), phone: S('0812345678'), assignedTo: S('เอ'), interestedModel: S('DEEPAL S07') }]], test_drives: [] })
    route()
    const r = await say('นัดทดลองขับ สมชาย พรุ่งนี้ 14:00', 'SELLER')
    expect(r).toContain('🚙 นัดทดลองขับแล้ว: สมชาย ใจดี · DEEPAL S07')
    expect(r).toMatch(/สวัสดีครับคุณสมชาย .*นัดทดลองขับ/)
    const post = calls.find(c => c.url.endsWith('/test_drives') && c.method === 'POST')
    expect(post.body.fields.time.stringValue).toBe('14:00')
    expect(post.body.fields.staff.stringValue).toBe('เอ')
  })
})

describe('LINE นัดโชว์รูม (v1.0.1833)', () => {
  it('books a showroom appointment', async () => {
    mock({ customers: [['c1', { firstName: S('สมชาย'), lastName: S('ใจดี'), phone: S('0812345678'), assignedTo: S('เอ'), interestedModel: S('DEEPAL S07') }]], appointments: [] })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : (String(url).endsWith('/appointments') && opt.method === 'POST') ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt)))
    const r = await say('นัดเซ็นสัญญา สมชาย พรุ่งนี้ 15:00', 'SELLER')
    expect(r).toContain('🏬 นัดเข้าโชว์รูมแล้ว: สมชาย ใจดี · ปิดดีล / เซ็นสัญญา')
    expect(r).toMatch(/สวัสดีครับคุณสมชาย .*นัดเข้าโชว์รูม/)
    const post = calls.find(c => c.url.endsWith('/appointments') && c.method === 'POST')
    expect(post.body.fields.salesperson.stringValue).toBe('เอ')
    expect(post.body.fields.custName.stringValue).toBe('สมชาย ใจดี')
  })
})

describe('LINE ยกเลิกคำขอ (v1.0.1839)', () => {
  const seller = () => { const orig = globalThis.fetch; vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : orig(url, opt))) }
  const data = { leave_requests: [['Lv12aXX', { staff: S('เอ'), type: S('sick'), from: S('2026-12-08'), to: S('2026-12-08'), status: S('pending') }]], overtime_records: [['Ot99zYY', { staff: S('บี'), hours: I(2), status: S('pending') }]] }
  it('cancels own pending leave', async () => {
    mock(data); seller()
    expect(await say('ยกเลิกคำขอ lv12a', 'SELLER')).toContain('🚫 ยกเลิกคำขอแล้ว: 🏖 ลาป่วย 08/12/2569')
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/leave_requests/Lv12aXX'))
    expect(p.body.fields.status.stringValue).toBe('cancelled')
  })
  it('refuses someone else request', async () => {
    mock(data); seller()
    expect(await say('ยกเลิกคำขอ ot99z', 'SELLER')).toContain('คำขอของคนอื่น')
    expect(calls.some(c => c.method === 'PATCH')).toBe(false)
  })
})

describe('LINE เลื่อน/ยกเลิกนัด (v1.0.1841)', () => {
  const seller = () => { const orig = globalThis.fetch; vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : orig(url, opt))) }
  const day = n => new Date(Date.now() + 7 * 36e5 + n * 864e5).toISOString().slice(0, 10)
  const data = () => ({ test_drives: [['Td1', { customerName: S('สมชาย ใจดี'), date: S(day(1)), time: S('10:00'), staff: S('เอ'), status: S('scheduled') }], ['Td2', { customerName: S('วิภา'), date: S(day(2)), time: S('15:00'), staff: S('บี'), status: S('scheduled') }]], appointments: [] })
  it('moves own test drive, keeps shop-wide clash rule', async () => {
    mock(data()); seller()
    expect(await say('เลื่อนนัด สมชาย มะรืน 15:00', 'SELLER')).toContain('มีนัดของ ลูกค้าของบี อยู่แล้ว')
    const rr = await say('เลื่อนนัด สมชาย มะรืน 16:00', 'SELLER')
    expect(rr).toContain('📅 เลื่อนนัดแล้ว: 🚙 สมชาย ใจดี')
    expect(rr).toMatch(/คุณสมชาย .*16:00 น\./)
    const p = calls.find(c => c.method === 'PATCH' && c.url.includes('/test_drives/Td1'))
    expect(p.body.fields.time.stringValue).toBe('16:00')
    expect(p.body.fields.date.stringValue).toBe(day(2))
  })
  it('cancels; cannot touch others', async () => {
    mock(data()); seller()
    expect(await say('ยกเลิกนัด วิภา', 'SELLER')).toContain('ไม่พบนัด')
    expect(await say('ยกเลิกนัดทดลองขับ สมชาย', 'SELLER')).toContain('🚫 ยกเลิกนัดแล้ว')
    expect(calls.find(c => c.method === 'PATCH' && c.url.includes('/test_drives/Td1')).body.fields.status.stringValue).toBe('cancelled')
  })
})

describe('owner quick reply buttons (v1.0.1846)', () => {
  it('รออนุมัติ reply carries ✅/❌ buttons for the owner', async () => {
    mock({ overtime_records: [['Ot77kAA', { staff: S('ซี'), hours: I(3), date: S('2026-12-05'), status: S('pending') }]] })
    await say('รออนุมัติ')
    const r = calls.filter(c => c.url.includes('/message/reply')).at(-1)
    expect(r.body.messages.at(-1).quickReply.items.map(i => i.action.text)).toContain('อนุมัติ ot77k')
  })
})

describe('help quick buttons (v1.0.1852)', () => {
  it('owner help carries shortcut buttons', async () => {
    mock({})
    await say('help')
    const r = calls.filter(c => c.url.includes('/message/reply')).at(-1)
    expect(r.body.messages.at(-1).quickReply.items.map(i => i.action.text)).toContain('รออนุมัติ')
  })
})

describe('LINE จดโน้ต (v1.0.1858)', () => {
  it('writes customer_notes for own customer', async () => {
    mock({ customers: [['c1', { firstName: S('วิภา'), lastName: S('ทดสอบ'), phone: S('0833333333'), assignedTo: S('เอ') }]] })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : (String(url).endsWith('/customer_notes') && opt.method === 'POST') ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt)))
    expect(await say('จด วิภา รอไฟแนนซ์อนุมัติ', 'SELLER')).toContain('📝 จดไว้ที่ วิภา ทดสอบ แล้ว')
    const post = calls.find(c => c.url.endsWith('/customer_notes'))
    expect(post.body.fields.text.stringValue).toBe('รอไฟแนนซ์อนุมัติ')
    expect(post.body.fields.customerId.stringValue).toBe('c1')
  })
})

describe('LINE ผลทดลองขับ (v1.0.1864)', () => {
  it('patches own test drive', async () => {
    const d = new Date(Date.now() + 7 * 3600e3 - 864e5).toISOString().slice(0, 10)
    mock({ test_drives: [['t1', { customerName: S('วิภา ทดสอบ'), date: S(d), time: S('14:00'), status: S('scheduled'), staff: S('เอ'), model: S('S07') }]] })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : ((String(url).includes('/test_drives/t1') && opt.method === 'PATCH') || (String(url).endsWith('/followups') && opt.method === 'POST')) ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt)))
    const rep = await say('ผลทดลองขับ วิภา สนใจมาก ชอบช่วงล่าง', 'SELLER')
    expect(rep).toContain('✅ บันทึกผลแล้ว')
    expect(rep).toContain('สวัสดีครับคุณวิภา ขอบคุณที่มาทดลองขับ S07')
    expect(rep).toContain('📄 ออกใบเสนอต่อเลย พิมพ์: ออกใบเสนอ วิภา S07')
    const p = calls.find(c => c.url.includes('/test_drives/t1') && c.method === 'PATCH')
    expect(p.body.fields.result.stringValue).toBe('interested')
    expect(p.body.fields.status.stringValue).toBe('done')
    expect(p.body.fields.notes.stringValue).toBe('ชอบช่วงล่าง')
    const fu = calls.find(c => c.url.endsWith('/followups') && c.method === 'POST')
    expect(fu.body.fields.purpose.stringValue).toBe('ติดตามหลังทดลองขับ')
    expect(fu.body.fields.salesperson.stringValue).toBe('เอ')
  })
})

describe('LINE ไม่มา (v1.0.1869)', () => {
  it('marks no-show and adds call follow-up', async () => {
    const d = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    mock({ appointments: [['a1', { custName: S('วิภา ทดสอบ'), date: S(d), time: S('15:00'), status: S('scheduled'), salesperson: S('เอ'), phone: S('0833333333') }]], customers: [['c1', { firstName: S('วิภา'), phone: S('083-333-3333') }]] })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : ((String(url).includes('/appointments/a1') && opt.method === 'PATCH') || (String(url).endsWith('/followups') && opt.method === 'POST')) ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt)))
    expect(await say('ไม่มา วิภา', 'SELLER')).toContain('📞 เพิ่ม "โทรนัดใหม่"')
    expect(calls.find(c => c.url.includes('/appointments/a1')).body.fields.status.stringValue).toBe('noshow')
    const fu = calls.find(c => c.url.endsWith('/followups'))
    expect(fu.body.fields.customerId.stringValue).toBe('c1')
  })
})

describe('LINE มาแล้ว → test drive (v1.0.1878)', () => {
  it('starts today\'s test drive when no showroom appointment', async () => {
    const d = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    mock({ appointments: [], test_drives: [['t2', { customerName: S('มานี ทดสอบ'), date: S(d), time: S('11:00'), status: S('scheduled'), staff: S('เอ'), model: S('S05') }]] })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : (String(url).includes('/test_drives/t2') && opt.method === 'PATCH') ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt)))
    expect(await say('มาแล้ว มานี', 'SELLER')).toContain('กำลังทดลองขับ S05')
    expect(calls.find(c => c.url.includes('/test_drives/t2')).body.fields.status.stringValue).toBe('in_progress')
  })
})
describe('seller สรุป (v1.0.1883)', () => {
  it('gets a hint instead of silence', async () => {
    mock({})
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : orig(url, opt)))
    expect(await say('สรุป', 'SELLER')).toContain('ของคุณพิมพ์')
  })
})
describe('seller owner-only approvals (v1.0.1884)', () => {
  it('hints instead of silence', async () => {
    for (const [q, want] of [['รออนุมัติ', 'คำขอของฉัน'], ['อนุมัติ ab12c', 'อนุมัติทาง LINE ได้เฉพาะเจ้าของ']]) {
      mock({})
      const orig = globalThis.fetch
      vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : orig(url, opt)))
      expect(await say(q, 'SELLER')).toContain(want)
    }
  })
})

describe('LINE อนุมัติคำขอให้บันทึกแทน (v1.0.2753)', () => {
  const M = f => ({ mapValue: { fields: f } })
  const req = (extra = {}) => ({ kind: S('fin'), label: S('ผลไฟแนนซ์ สมชาย → อนุมัติ'), targetId: S('FA1'), data: M({ status: S('approved'), loanAmount: I(900000), hacked: S('x') }), before: M({ status: S('submitted') }), by: S('เอ'), status: S('pending'), ...extra })
  const withApp = status => { mock({ manager_requests: [['Mg11kZZ', req()]] }); const f = globalThis.fetch; vi.stubGlobal('fetch', vi.fn(async (u, o = {}) => { if (String(u).endsWith('/finance_applications/FA1') && !o.method) return status ? { ok: true, status: 200, json: async () => ({ fields: { status: S(status) } }) } : { ok: false, status: 503, json: async () => ({}) }; return f(u, o) })) }
  it('writes the finance result, then closes the request', async () => {
    withApp('submitted')
    expect(await say('อนุมัติ mg11k')).toContain('✅ อนุมัติผลไฟแนนซ์ สมชาย')
    const p = calls.filter(c => c.method === 'PATCH' && /FA1|Mg11kZZ/.test(c.url))
    expect(p.map(c => /FA1/.test(c.url) ? 'app' : 'req')).toEqual(['app', 'req'])
    expect(p[0].body.fields.status.stringValue).toBe('approved'); expect(p[0].body.fields.hacked).toBeUndefined()
  })
  it('already changed → no overwrite', async () => {
    withApp('rejected'); expect(await say('อนุมัติ mg11k')).toContain('ไม่ได้เขียนทับ')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('FA1'))).toBe(false)
  })
  it('read error → request stays pending', async () => {
    withApp(''); expect(await say('อนุมัติ mg11k')).toContain('บันทึกไม่สำเร็จ')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('Mg11kZZ'))).toBe(false)
  })
  it('reject only closes the request', async () => {
    withApp('submitted'); expect(await say('ไม่อนุมัติ mg11k')).toContain('❌ ไม่อนุมัติ')
    expect(calls.some(c => c.method === 'PATCH' && c.url.includes('FA1'))).toBe(false)
  })
})

describe('LINE ขอ OT เกิน 36 ชม./สัปดาห์ (v1.0.3050)', () => {
  it('warns the requester and the owner when the week goes over 36 hours', async () => {
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    mock({
      staff: [['s1', { firstName: S('สมศรี'), lastName: S('ใจดี'), nickname: S('เอ'), uid: S('u7'), dept: S('ขาย') }]],
      users: [['h1', { role: S('hr'), displayName: S('HR') }]],
      overtime_records: [['o1', { staff: S('สมศรี ใจดี'), date: S(today), hours: I(35), status: S('approved') }]],
    })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : String(url).includes('/overtime_records?documentId=') ? { ok: true, status: 200, json: async () => ({}), text: async () => '' } : orig(url, opt)))
    const r = await say('ขอ OT วันนี้ 2 ชม. เคลียร์งาน', 'SELLER')
    expect(r).toMatch(/รวม OT\/ทำงานวันหยุด 37 ชม\. เกินกฎหมาย 36 ชม\.\/สัปดาห์ \(1 ชม\.\)/)
    const push = calls.find(c => c.url.includes('/message/push') && JSON.stringify(c.body).includes('OWNER'))
    expect(JSON.stringify(push?.body || {})).toContain('เกินกฎหมาย 36')
  })
})

describe('LINE ขอลา: ผู้อนุมัติเห็นคนฝ่ายเดียวกันที่ลาซ้อน (v1.0.3071)', () => {
  it('owner push lists same-dept overlap', async () => {
    const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
    mock({
      staff: [['s1', { firstName: S('สมศรี'), lastName: S('ใจดี'), nickname: S('เอ'), uid: S('u7'), dept: S('ฝ่ายขาย') }]],
      users: [['h1', { role: S('hr'), displayName: S('HR') }]],
      leave_requests: [['x1', { staff: S('มานี มีนา'), type: S('annual'), from: S(today), to: S(today), status: S('approved'), dept: S('ฝ่ายขาย') }], ['x2', { staff: S('ชูใจ'), type: S('sick'), from: S(today), status: S('approved'), dept: S('ฝ่ายบริการ') }]],
    })
    const orig = globalThis.fetch
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : String(url).includes('/leave_requests?documentId=') ? { ok: true, status: 200, json: async () => ({}), text: async () => '' } : orig(url, opt)))
    const r = await say('ขอลาป่วย วันนี้ ไม่สบาย', 'SELLER')
    expect(r).not.toContain('มานี')
    const push = calls.find(c => c.url.includes('/message/push') && JSON.stringify(c.body).includes('OWNER'))
    const t = JSON.stringify(push?.body || {})
    expect(t).toContain('ฝ่ายขายลาอยู่แล้ว 1 คน: มานี มีนา')
    expect(t).not.toContain('ชูใจ')
  })
})

describe('LINE วันหยุดปี 2570 (v1.0.3082)', () => {
  it('owner gets whole-year list with 13-day check', async () => {
    mock({ holidays: [['h1', { date: S('2027-01-01'), name: S('วันขึ้นปีใหม่'), type: S('national') }], ['h2', { date: S('2027-12-31'), name: S('สิ้นปี'), type: S('national') }]] })
    const r = await say('วันหยุดปี 2570 ครบไหม')
    expect(r).toContain('📅 วันหยุดปี 2570: 2 รายการ')
    expect(r).toContain('ยังขาด 11 วัน')
    expect(r).toContain('• 31/12 สิ้นปี 🏦')
  })
})

describe('LINE: คนที่ลาออกแล้วไม่ได้สิทธิ์ทีมงาน (v1.0.3089)', () => {
  it('former staff registration is treated as not registered', async () => {
    const run = async status => {
      mock({ staff: [['s1', { firstName: S('สมศรี'), lastName: S('ใจดี'), nickname: S('เอ'), uid: S('u7'), ...(status ? { status: S(status) } : {}) }]], users: [['h1', { role: S('hr'), displayName: S('HR') }]] })
      const orig = globalThis.fetch
      vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => String(url).includes('/line_sales_targets/SELLER') ? { ok: true, status: 200, json: async () => ({ fields: { name: S('เอ') } }), text: async () => '' } : String(url).includes('/leave_requests?documentId=') ? (calls.push({ url: String(url), method: opt.method, body: JSON.parse(opt.body) }), { ok: true, status: 200, json: async () => ({}), text: async () => '' }) : orig(url, opt)))
      const r = await say('ขอลาป่วย วันนี้ ไม่สบาย', 'SELLER')
      return { r, posted: calls.some(c => c.url.includes('/leave_requests?documentId=')) }
    }
    const active = await run('')
    expect(active.posted).toBe(true)
    const gone = await run('inactive')
    expect(gone.posted).toBe(false)
    expect(gone.r).not.toContain('📤 ยื่นใบลาแล้ว')
  })
})
