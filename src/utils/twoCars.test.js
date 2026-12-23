import { it, expect } from 'vitest'
import { bestCar } from './bookingMatch.js'
import { finBookingPlan } from './finBooking.js'
import { bookingFormCheck, deliveryFormCheck, slipBookingPlan } from './docReader.js'
const c = { id: 'c', firstName: 'ทดสอบ', phone: '0800000000' }
const A = { id: 'a', bookingNo: 'B1', customerId: 'c', status: 'ยอดจองคงค้าง', brand: 'DEEPAL', model: 'S07', variant: 'Pro', colorOut: 'ขาว', bookingDeposit: 5000, financeAmount: 900000, bookingDate: '2026-12-02' }
const B = { ...A, id: 'b', bookingNo: 'B2', model: 'S05', variant: 'Max', colorOut: 'ดำ', financeAmount: 700000, bookingDate: '2026-12-01' }
it('bestCar เลือกใบที่รถตรง ไม่ตรงเลย = ลำดับเดิม', () => {
  expect(bestCar([A, B], 'DEEPAL S05 Max').id).toBe('b')
  expect(bestCar([A, B], 'Seal').id).toBe('a')
  expect(bestCar([A, B], '').id).toBe('a')
  expect(bestCar([], 'S05')).toBeNull()
  expect(bestCar([{ ...A, id: 'x', variant: 'Pro' }, { ...A, id: 'y', variant: 'Max' }], { model: 'S07', variant: 'Max' }).id).toBe('y')
})
it('ใบจอง/ใบส่งมอบกระดาษ ลงใบของคันนั้น', () => {
  expect(bookingFormCheck({ model: 'S05' }, c, [A, B]).booking.id).toBe('b')
  expect(deliveryFormCheck({ model: 'S05' }, c, [A, B]).booking.id).toBe('b')
  expect(deliveryFormCheck({}, c, [A, B]).booking.id).toBe('a')
  expect(bookingFormCheck({ model: 'S07', color: 'ดำ' }, c, [A, { ...A, id: 'z', colorOut: 'ดำ' }]).booking.id).toBe('z')
})
it('ผลไฟแนนซ์ลงใบที่รถ/ยอดจัดตรงกับใบยื่น', () => {
  const p = app => finBookingPlan('approved', { customerId: 'c', bank: 'KTB', ...app }, { bookings: [A, B], today: '2026-12-23' }).booking.id
  expect(p({ vehicle: 'DEEPAL S05' })).toBe('b'); expect(p({ loanAmount: 700000 })).toBe('b'); expect(p({})).toBe('a')
})
it('สลิปใบที่สองลงใบจองที่ยังไม่มีสลิป · สลิปเดิมส่งซ้ำลงใบเดิม', () => {
  const paid = { ...A, paymentVerifyStatus: 'รอการเงินยืนยัน', paymentSlip: { ref: 'R1', amount: 5000 } }
  expect(slipBookingPlan({ amount: 5000, ref: 'R2' }, c, [paid, B]).booking.id).toBe('b')
  expect(slipBookingPlan({ amount: 5000, ref: 'R1' }, c, [paid, B]).booking.id).toBe('a')
  expect(slipBookingPlan({ amount: 5000, ref: 'R2' }, c, [paid]).booking.id).toBe('a')
})
