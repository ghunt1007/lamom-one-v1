import { it, expect } from 'vitest'
import { twinBooking, dupCarryPatch, dupCarryText } from './dupBooking.js'
const o = { id: 'a', bookingNo: 'T1', customerId: 'c', model: 'S05', bookingDeposit: 5000, paymentVerifyStatus: 'รอการเงินยืนยัน', paymentSlip: { amount: 5000, ref: 'A' }, finStatus: 'ผ่าน', approveDate: '2026-12-20', financeCo: 'กสิกร', files: [{ url: 'u1' }], quotationId: 'q' }
const nb = { id: 'b', bookingNo: 'BK9', customerId: 'c', model: 's05', status: 'ยอดจองคงค้าง' }
it('หาใบคู่: คนเดียวกัน รถเดียวกันเท่านั้น', () => {
  expect(twinBooking(o, [o, nb])?.id).toBe('b')
  expect(twinBooking(o, [{ ...nb, model: 'S07' }])).toBe(null)
  expect(twinBooking(o, [{ ...nb, customerId: 'z' }])).toBe(null)
  expect(twinBooking(o, [{ ...nb, status: 'ถอนจอง' }])).toBe(null)
  expect(twinBooking({ ...o, vin: 'V1' }, [{ ...nb, vin: 'V2' }])).toBe(null)
})
it('สลิปที่รอตรวจ ผลไฟแนนซ์ ไฟล์แนบ ตามไปใบที่เหลือ', () => {
  const p = dupCarryPatch(o, nb)
  expect(p).toMatchObject({ bookingDeposit: 5000, paymentVerifyStatus: 'รอการเงินยืนยัน', paymentSlip: { amount: 5000, ref: 'A' }, finStatus: 'ผ่าน', financeCo: 'กสิกร', files: [{ url: 'u1' }], quotationId: 'q' })
  expect('movedFrom' in p).toBe(false)
  expect(dupCarryText(p)).toBe('เงินจอง/สลิป · ผลไฟแนนซ์ · ไฟล์แนบ')
})
it('ไม่ทับของเดิม และไม่นับสลิปซ้ำ', () => {
  const full = { ...o, id: 'b', finStatus: 'รอผล' }
  expect(dupCarryPatch(o, full)).toEqual({})
  expect(dupCarryPatch(o, { ...full, paymentVerifyStatus: 'ยืนยันแล้ว' })).toEqual({})
  const p = dupCarryPatch({ ...o, paymentVerifyStatus: 'ยืนยันแล้ว', paidSlips: [{ amount: 5000, ref: 'A' }, { amount: 90000, ref: 'B' }], paymentSlip: { amount: 90000, ref: 'B' } }, { ...full, paymentVerifyStatus: 'ยืนยันแล้ว' })
  expect(p.paidSlips.map(s => s.ref)).toEqual(['A', 'B']); expect(p.paymentVerifyStatus).toBe('ยืนยันแล้ว')
})
it('ใบที่การเงินยืนยันเองโดยไม่มีสลิป', () => {
  const c = { ...o, paymentSlip: null, paymentVerifyStatus: 'ยืนยันแล้ว' }
  expect(dupCarryPatch(c, nb)).toMatchObject({ paymentVerifyStatus: 'ยืนยันแล้ว', bookingDeposit: 5000 })
  expect(dupCarryPatch(c, { ...nb, bookingDeposit: 5000, paymentVerifyStatus: 'ยืนยันแล้ว' }).paidSlips).toBeUndefined()
})
