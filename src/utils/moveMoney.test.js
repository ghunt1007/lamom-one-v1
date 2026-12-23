import { it, expect, vi } from 'vitest'
const w = []
let rows = []
vi.mock('../core/db.js', () => ({ listDocs: async () => rows, updateDocData: async (c, id, p) => { w.push({ id, p }) } }))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
const { movedInto, carryMovedMoney } = await import('./moveMoney.js')
const { moveMoneyPatch, slipSum, confirmedSlips, waitingSlips } = await import('./paySlips.js')
const O = { id: 'o', bookingNo: 'B1', customerId: 'c', status: 'ถอนจอง', moveMoney: true, bookingDeposit: 5000, paymentVerifyStatus: 'ยืนยันแล้ว', paymentVerifiedAt: '2026-12-02' }
const N = { id: 'n', bookingNo: 'B2', customerId: 'c', status: 'ยอดจองคงค้าง' }
it('เงินที่ยืนยันแล้วและสลิปที่รอ ตามไปใบใหม่', () => {
  const p = moveMoneyPatch({ ...O, paymentVerifyStatus: 'รอการเงินยืนยัน', paidSlips: [{ amount: 5000, ref: 'A' }], paymentSlip: { amount: 90000, ref: 'B' } }, N)
  const b = { ...N, ...p }
  expect(b.bookingDeposit).toBe(5000); expect(slipSum(confirmedSlips(b))).toBe(5000); expect(waitingSlips(b).map(s => s.ref)).toEqual(['B'])
})
it('ยืนยันเองไม่มีสลิป → ถือเป็นเงินจองที่ยืนยันแล้ว · ไม่เคยแจ้งการเงิน → ย้ายแค่ยอดเงินจอง', () => {
  expect(moveMoneyPatch(O, N)).toMatchObject({ paymentVerifyStatus: 'ยืนยันแล้ว', paidSlips: [{ amount: 5000, from: 'B1' }] })
  expect(moveMoneyPatch({ ...O, paymentVerifyStatus: '' }, N)).toEqual({ movedFrom: 'B1', bookingDeposit: 5000 })
})
it('ใบใหม่เข้าแอปทีหลัง ย้ายครั้งเดียว · เลขใบใหม่ไม่ตรง → ไม่ย้าย', async () => {
  rows = [{ ...O }, { ...N }]
  expect(movedInto([{ ...O, newBookingNo: 'B9' }], N)).toEqual([])
  expect(await carryMovedMoney(N)).toBe(1); expect(w.map(x => x.id)).toEqual(['n', 'o'])
  expect(await carryMovedMoney(N)).toBe(0)
})
it('refundDue: ถอนจองจาก Sheet หลังจ่ายดาวน์ คืนครบทุกก้อน', async () => {
  const { refundDue, financeQueue } = await import('./financeQueue.js')
  const b = { status: 'ถอนจอง', bookingDeposit: 5000, paymentVerifyStatus: 'ยืนยันแล้ว', paidSlips: [{ amount: 5000, ref: 'A' }, { amount: 50000, ref: 'B' }], paymentSlip: { amount: 50000, ref: 'B' } }
  expect(refundDue(b)).toBe(55000); expect(financeQueue([b], '2026-12-23').refundAmt).toBe(55000)
  expect(refundDue({ ...b, refundAmount: 4000 })).toBe(4000); expect(refundDue({ down: 7000 })).toBe(7000)
})
