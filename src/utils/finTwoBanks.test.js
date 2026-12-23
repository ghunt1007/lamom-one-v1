import { it, expect } from 'vitest'
import { finBookingPlan } from './finBooking.js'
const plan = (b, app) => finBookingPlan('approved', { customerId: 'c', ...app }, { bookings: [{ id: 'b', customerId: 'c', status: 'ยอดจองคงค้าง', bookingNo: 'B1', financeAmount: 800000, ...b }], today: '2026-12-23' })
const ok = { finStatus: 'ผ่าน', approveDate: '2026-12-20', financeCo: 'KTB' }
it('อีกเจ้าให้ยอดน้อย ไม่เตือนใบที่ผ่านเต็มกับเจ้าเดิมแล้ว', () => {
  expect(plan(ok, { bank: 'SCB', approvedLoan: 600000 })).toBeNull()
  expect(plan(ok, { bank: 'KTB', approvedLoan: 600000 }).patch.finRecheck).toContain('200,000')
})
it('เจ้าเดิมให้ไม่เต็ม อีกเจ้าให้ครบ → ไม่ลบคำเตือนเงียบๆ แต่ชวนเลือกเจ้า', () => {
  const p = plan({ ...ok, finRecheck: 'ไฟแนนซ์ให้ยอดจัด ฿600,000 — คุย' }, { bank: 'SCB', approvedLoan: 800000 }).patch
  expect(p.finRecheck).toContain('SCB อนุมัติด้วย ส่วน KTB'); expect(p.financeCo).toBeUndefined()
  expect(plan({ ...ok, finRecheck: 'x' }, { bank: 'KTB', approvedLoan: 800000 }).patch.finRecheck).toBe('')
})
