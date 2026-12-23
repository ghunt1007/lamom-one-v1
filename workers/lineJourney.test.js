// (v1.0.2909) ลูกค้าใหม่ 1 คน เดินครบทางด้วยเอกสารที่เซลส์ส่งใน LINE แล้วพิมพ์ "บันทึก" ทีละใบ
// ฐานข้อมูลจำลองในหน่วยความจำ: อ่านแล้วได้เฉพาะช่องที่ขอ (เหมือน Firestore จริง) เพื่อจับช่องที่ลืมขอ
import { it, expect, vi, afterEach } from 'vitest'
import { lineDocCommand } from './lineDoc.js'
import { decodeFsValue } from './daily-report.js'
import { parseDocReply, docPending } from '../src/utils/docReader.js'

afterEach(() => vi.unstubAllGlobals())
const cust = { name: 'สมใจ ใหม่มาก', phone: '0895551234' }, VIN = 'LVTDB7654321AAA01'
const un = f => Object.fromEntries(Object.entries(f || {}).map(([k, v]) => [k, decodeFsValue(v)]))

function world(db) {
  let n = 0
  vi.stubGlobal('fetch', vi.fn(async (url, o = {}) => {
    const u = new URL(String(url)), [col, id] = (u.pathname.split('/documents/')[1] || '').split('/').map(decodeURIComponent)
    if (!col) return { ok: false, status: 404, json: async () => ({}) }
    db[col] = db[col] || []
    const body = o.body ? un(JSON.parse(o.body).fields) : null
    if (o.method === 'POST') { const nid = u.searchParams.get('documentId') || `${col}_${++n}`; db[col].push({ id: nid, ...body }); return { ok: true, json: async () => ({ name: `a/${nid}` }) } }
    const cur = db[col].find(x => x.id === id)
    if (o.method === 'PATCH') { if (cur) Object.assign(cur, body); else db[col].push({ id, ...body }); return { ok: true, json: async () => ({}) } }
    return { ok: false, status: 404, json: async () => ({}) }
  }))
  const deps = {
    runQuery: async (e, t, col, a, b, lim, fields) => (db[col] || []).map(x => fields?.length ? Object.fromEntries(Object.entries(x).filter(([k]) => k === 'id' || fields.includes(k))) : { ...x }),
    decode: x => x, today: '2026-12-24', now: '2026-12-24T03:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner: false }, tellOwner: async () => true, tellSeller: async () => true,
    addLead: async (e, t, text, seller) => { db.customers.push({ id: 'cNew', firstName: 'สมใจ', lastName: 'ใหม่มาก', phone: cust.phone, assignedTo: seller, stage: 'lead', companyId: 'c1' }); return '✅ เพิ่มลีดแล้ว' },
  }
  return async (cat, extra, who) => {
    const res = parseDocReply(JSON.stringify({ category: cat, title: 'เอกสาร ' + cat, summary: 's', keyPoints: ['k'], ...extra })), code = 'c' + (++n)
    db.ai_documents = [{ id: 'd' + n, code, lineUserId: 'U1', category: res.category, title: res.title, summary: 's', companyId: 'c1', pending: docPending(res) }]
    const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code, pick: 0 }, { ...deps, who: who || deps.who })
    if (process.env.JOURNEY) console.log(`### ${cat}\n${r.text}\n`)
    return r.text
  }
}
it('แชต → ทดลองขับ → รถเทิร์น → ใบเสนอ → สลิป → เอกสาร → ไฟแนนซ์ → ประกัน → ประเมิน', async () => {
  const db = { customers: [], bookings: [] }, send = world(db), bad = []
  const go = async (...a) => { const t = await send(...a); if (/บันทึกไม่|⌛|❓/.test(t)) bad.push([a[0], t]); return t }
  await go('chat_capture', { chat: { model: 'S05', interest: 'hot', questions: ['ดาวน์เท่าไหร่'], budget: '', monthly: 12000, reply: 'สวัสดีครับ' }, customer: cust })
  await go('testdrive_form', { td: { model: 'S05', date: '2026-12-25', time: '14:00', signed: true }, customer: { ...cust, docTypes: ['ใบขับขี่'] } })
  await go('trade_in', { car: { brand: 'Honda', model: 'City', year: 2018, plate: '2กก 555', km: 80000, offer: 250000, owner: cust.name }, customer: { ...cust, docTypes: ['เล่มทะเบียน'] } })
  await go('own_quote', { rival: { dealer: 'ร้านเรา', brand: 'DEEPAL', model: 'S05', color: 'ขาว', price: 799000, downPayment: 160000, term: 60, rate: 2.5, monthly: 11900 }, customer: cust })
  db.bookings.push({ id: 'b1', customerId: 'cNew', custName: cust.name, phone: cust.phone, bookingNo: 'BK-7777', bookingDate: '2026-12-24', brand: 'DEEPAL', model: 'S05', colorOut: 'ขาว', price: 799000, down: 160000, bookingDeposit: 10000, financeAmount: 639000, financeCo: 'กสิกร', finStatus: 'รอผล', status: 'ยอดจองคงค้าง', salesName: 'เอ' })
  await go('payment_slip', { slip: { amount: 10000, paidAt: '2026-12-24T09:30', bank: 'SCB', purpose: 'deposit' }, customer: cust })
  await go('customer_doc', { customer: { ...cust, docTypes: ['บัตรประชาชน', 'สลิปเงินเดือน'], income: 45000, birthDate: '1990-05-01' } })
  await go('finance_result', { finance: { bank: 'กสิกร', result: 'approved', loanAmount: 639000, months: 60, rate: 2.5, monthly: 11900 }, customer: cust })
  await go('insurance_policy', { insurance: { insurer: 'วิริยะ', type: 'class1', premium: 18000, expiryDate: '2027-12-29' }, customer: cust })
  await go('delivery_form', { booking: { bookingNo: 'BK-7777', model: 'S05', color: 'ขาว', vin: VIN, signed: true }, customer: { ...cust, docTypes: ['ใบส่งมอบรถ'] } })
  await go('csat_form', { survey: { csat: 5, nps: 10, comment: 'ดีมาก', kind: 'delivery' }, customer: cust })
  Object.assign(db.bookings[0], { status: 'ส่งมอบแล้ว', vin: VIN })
  await go('finance_payout', { cars: [{ custName: 'น.ส.สมใจ ใหม่มาก', vin: VIN, amount: 639000, bank: 'กสิกร', date: '2026-12-30' }] }, { userId: 'U1', name: 'เอ', isOwner: true })
  if (process.env.JOURNEY) console.log(JSON.stringify(db, null, 1))
  expect(bad).toEqual([])
  expect(db.customers).toHaveLength(1)
  for (const c of ['test_drives', 'trade_ins', 'csat', 'insurance_renewals']) expect([c, (db[c] || []).length]).toEqual([c, 1])
  expect(db.bookings).toHaveLength(1)
  expect(db.bookings[0].paymentSlip.paidAt).toContain('2026-12-24')
  expect(db.bookings[0]).toMatchObject({ finStatus: 'ผ่าน', paymentVerifyStatus: 'รอการเงินยืนยัน', finPaidAmount: 639000 })
})
