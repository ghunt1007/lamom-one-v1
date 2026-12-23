import { it, expect, vi, beforeEach } from 'vitest'
const st = { docs: {}, writes: [], notes: [] }
vi.mock('../core/db.js', () => ({
  listDocs: async col => Object.entries(st.docs[col] || {}).map(([id, d]) => ({ id, ...d })),
  readDoc: async (col, id) => st.docs[col]?.[id] ? { id, ...st.docs[col][id] } : null,
  updateDocData: async (col, id, p) => { st.writes.push({ col, id, p }); Object.assign(st.docs[col][id], p) },
}))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
vi.mock('./teamNotify.js', () => ({ notifyTeam: n => st.notes.push(n) }))
const { attachWaitingDocs, docsWaiting } = await import('./waitingDocs.js')
const { todayBangkok } = await import('./format.js')
const slip = { amount: 5000, ref: 'R1', paidAt: '2026-12-01T10:00' }, at = todayBangkok() + 'T01:00:00Z'
const bk = { customerId: 'c', custName: 'ทดสอบ', bookingNo: 'B1', status: 'ยอดจองคงค้าง', bookingDeposit: 5000, financeAmount: 700000, finStatus: 'รอผล' }
const doc = waitBk => ({ status: 'saved', createdAt: at, savedTo: { customerId: 'c', waitBk } })
beforeEach(() => { st.writes = []; st.notes = []; st.docs = { customers: { c: { firstName: 'ทดสอบ' } }, bookings: { b: { ...bk } }, finance_applications: {}, ai_documents: { d1: doc({ slip }), d2: doc({ finance: { result: 'approved', bank: 'KTB', loanAmount: 700000 } }) } } })
it('ใบจองเข้าแอปทีหลัง → สลิปเข้าคิวการเงิน ผลไฟแนนซ์ลงใบจอง ครั้งเดียว', async () => {
  expect(await attachWaitingDocs({ id: 'b', ...bk })).toBe(2)
  expect(st.docs.bookings.b).toMatchObject({ paymentVerifyStatus: 'รอการเงินยืนยัน', paymentSlip: { ref: 'R1' }, finStatus: 'ผ่าน' })
  expect(st.docs.ai_documents.d1.savedTo).toMatchObject({ waitBk: null, slip: { id: 'b' } })
  expect(st.notes).toHaveLength(1)
  st.writes = []
  expect(await attachWaitingDocs({ id: 'b', ...bk })).toBe(0); expect(st.writes).toEqual([])
})
it('สร้างใบจองจากสลิปนั้นเอง → ไม่แจ้งซ้ำ', async () => {
  delete st.docs.ai_documents.d2
  Object.assign(st.docs.bookings.b, { paymentSlip: slip, paymentVerifyStatus: 'รอการเงินยืนยัน' })
  expect(await attachWaitingDocs({ id: 'b', ...bk })).toBe(1)
  expect(st.notes).toHaveLength(0); expect(st.writes.every(w => w.col === 'ai_documents')).toBe(true)
})
it('เก่าเกิน 60 วัน / ยกเลิกการบันทึกแล้ว / ไม่มีลูกค้า → ข้าม', async () => {
  expect(docsWaiting([{ ...doc({ slip }), createdAt: '2026-01-01T00:00:00Z' }, { ...doc({ slip }), status: 'undone' }], todayBangkok())).toEqual([])
  expect(await attachWaitingDocs({ id: 'b' })).toBe(0)
})
