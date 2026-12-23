// (v1.0.2905) เอกสารของลูกค้าที่ยังไม่มีในระบบ ส่งทาง LINE → "✅ บันทึก" ครั้งเดียว เพิ่มลูกค้า + ผูกเอกสาร + ลงนัดทดลองขับ
import { it, expect, vi, afterEach } from 'vitest'
import { lineDocCommand } from './lineDoc.js'
import { parseDocReply, docPending } from '../src/utils/docReader.js'

afterEach(() => vi.unstubAllGlobals())
async function run(customers, customer) {
  const res = parseDocReply(JSON.stringify({ category: 'testdrive_form', title: 'ใบขอทดลองขับ', summary: 's', keyPoints: ['k'], customer, td: { model: 'S05', date: '2026-12-24', time: '14:00', signed: true } }))
  const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: res.category, title: res.title, summary: res.summary, companyId: 'c1', pending: docPending(res) }, calls = [], added = []
  vi.stubGlobal('fetch', vi.fn(async (url, o) => {
    if (o?.method === 'POST') calls.push([String(url).match(/documents\/([a-z_]+)/)?.[1], JSON.parse(o.body).fields])
    return o?.method ? { ok: true, json: async () => ({ name: 'x/y/n' + calls.length }) } : { ok: false, status: 404, json: async () => ({}) }
  }))
  const deps = { runQuery: async (e, t, col) => ({ ai_documents: [doc], customers })[col] || [], decode: x => x, today: '2026-12-23', now: '2026-12-23T03:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner: false }, tellOwner: async () => {},
    addLead: async (e, t, text, seller) => { added.push([text, seller]); customers.push({ id: 'cNew', firstName: 'สมใจ', lastName: 'ใหม่มาก', phone: '0895551234', assignedTo: seller }); return '✅ เพิ่มลีดแล้ว' } }
  return { r: await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0 }, deps), calls, added }
}
it('ชื่อ+เบอร์ครบ → เพิ่มลูกค้าใหม่ในชื่อเซลส์ที่ส่ง และลงนัดทดลองขับ', async () => {
  const { r, calls, added } = await run([], { name: 'สมใจ ใหม่มาก', phone: '0895551234' })
  expect(added).toEqual([['ลีดใหม่ สมใจ ใหม่มาก 0895551234 S05', 'เอ']])
  expect(r.text).toContain('➕ เพิ่มลูกค้าใหม่ สมใจ ใหม่มาก')
  const td = calls.find(c => c[0] === 'test_drives')[1]
  expect(td.customerId.stringValue).toBe('cNew'); expect(td.time.stringValue).toBe('14:00')
})
it('ไม่มีเบอร์ → ไม่เพิ่มเอง บอกวิธีเพิ่ม', async () => {
  const { r, added } = await run([], { name: 'สมใจ ใหม่มาก', phone: '' })
  expect(added).toHaveLength(0); expect(r.text).toContain('ลีดใหม่')
})

it('(v1.0.2906) สรุปผลไฟแนนซ์หลายราย → ลงผลทุกรายที่จับคู่ได้ + นัดโทร + แจ้งเซลส์', async () => {
  const res = parseDocReply(JSON.stringify({ category: 'finance_list', title: 'สรุปผล', summary: 's', keyPoints: ['k'], cars: [{ custName: 'สมชาย ใจดี', result: 'approved', bank: 'กสิกร' }, { custName: 'วิภา สุขใจ', result: 'rejected', bank: 'ttb' }, { custName: 'ไม่รู้จัก', result: 'approved' }] }))
  const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: res.category, title: res.title, summary: 's', companyId: 'c1', pending: docPending(res) }, calls = [], told = []
  vi.stubGlobal('fetch', vi.fn(async (url, o) => { if (o?.method) calls.push([o.method, String(url).match(/documents\/([a-z_]+)/)?.[1]]); return o?.method ? { ok: true, json: async () => ({ name: 'x/y/n' + calls.length }) } : { ok: false, status: 404, json: async () => ({}) } }))
  const data = { ai_documents: [doc], customers: [{ id: 'c1', firstName: 'สมชาย', lastName: 'ใจดี', assignedTo: 'บี' }, { id: 'c2', firstName: 'วิภา', lastName: 'สุขใจ', assignedTo: 'บี' }],
    finance_applications: [{ id: 'a1', customerId: 'c1', custName: 'สมชาย ใจดี', bank: 'กสิกร', status: 'submitted' }], bookings: [{ id: 'b2', customerId: 'c2', custName: 'วิภา สุขใจ', status: 'ยอดจองคงค้าง', finStatus: 'รอผล', bookingDate: '2026-12-18' }] }
  const deps = { runQuery: async (e, t, col) => data[col] || [], decode: x => x, today: '2026-12-23', now: '2026-12-23T03:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner: true }, tellOwner: async () => {}, tellSeller: async (s, m) => { told.push([s, m]); return true } }
  const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0 }, deps)
  expect(r.text).toContain('ลงผลในแอปแล้ว 2 ราย'); expect(r.text).toContain('หาลูกค้าไม่เจอ'); expect(r.text).not.toContain('⚠️ บันทึกไม่')
  const cols = calls.map(c => c[1]); expect(cols).toContain('finance_applications'); expect(cols).toContain('bookings'); expect(cols.filter(c => c === 'followups')).toHaveLength(2)
  expect(told).toHaveLength(1); expect(told[0][1]).toContain('วิภา')
})

it('(v1.0.2908) ไฟแนนซ์โอนค่ารถ → เจ้าของลงในใบจองได้ เซลส์ลงไม่ได้และเอกสารยังอยู่', async () => {
  const res = parseDocReply(JSON.stringify({ category: 'finance_payout', title: 'ใบแจ้งโอน', summary: 's', keyPoints: ['k'], cars: [{ custName: 'สมชาย ใจดี', amount: '790,000', loanAmount: 800000, bank: 'กสิกร', date: '2026-12-24' }] }))
  const go = async isOwner => {
    const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: res.category, title: res.title, summary: 's', companyId: 'c1', pending: docPending(res) }, calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, o) => { if (o?.method) calls.push([String(url).match(/documents\/([a-z_]+)/)?.[1], JSON.parse(o.body || '{}').fields]); return o?.method ? { ok: true, json: async () => ({ name: 'x/y/n1' }) } : { ok: false, status: 404, json: async () => ({}) } }))
    const data = { ai_documents: [doc], bookings: [{ id: 'b1', custName: 'สมชาย ใจดี', status: 'ส่งมอบแล้ว', financeAmount: 800000 }] }
    const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0 }, { runQuery: async (e, t, col) => data[col] || [], decode: x => x, today: '2026-12-24', now: '2026-12-24T03:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner }, tellOwner: async () => {} })
    return { r, calls }
  }
  const a = await go(true)
  expect(a.r.text).toContain('ลงในใบจองแล้ว 1 คัน'); expect(a.r.text).toContain('น้อยกว่ายอดจัด 10,000 บาท')
  expect(a.calls.find(c => c[0] === 'bookings')[1].finPaidAmount).toBeTruthy()
  const s = await go(false)
  expect(s.r.text).toContain('🔒'); expect(s.calls).toHaveLength(0)
})
