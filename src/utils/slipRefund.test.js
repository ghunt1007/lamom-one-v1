import { it, expect } from 'vitest'
import { slipRefundPlan, slipRefundLine } from './docReader.js'
const c = { id: 'c', firstName: 'ทดสอบ', lastName: 'ระบบดี', phone: '0800000000' }
const W = { id: 'w', bookingNo: 'B1', customerId: 'c', status: 'ถอนจอง', bookingDeposit: 5000 }
const f = (s, b = [W]) => slipRefundPlan({ amount: 5000, paidAt: '2026-12-20T10:00', ...s }, c, b, { today: '2026-12-23', by: 'การเงิน' })
it('ผู้รับเงินเป็นลูกค้า + ใบถอนที่รอคืนยอดนี้ → คืนเงินแล้ว', () => {
  for (const toName of ['นาย ทดสอบ ระบบดี', 'คุณทดสอบ ร***', 'นายทดสอบ']) expect(f({ toName }).patch).toMatchObject({ refundStatus: 'คืนเงินแล้ว', refundAmount: 5000, refundedAt: '2026-12-20' })
  expect(slipRefundLine(f({ toName: 'ทดสอบ' }), true, 'ทดสอบ')).toContain('บันทึกว่าคืนเงินจองแล้ว')
})
it('โอนเข้าร้าน / ชื่ออื่น / ไม่เห็นผู้รับ → ไม่ใช่สลิปคืนเงิน', () => {
  for (const toName of ['บจก. ทดสอบรถยนต์', 'สมชาย ใจดี', '', 'ทดสอบ คนละสกุล']) expect(f({ toName })).toBeNull()
})
it('คืนไปแล้ว/ยอดไม่ตรง → ไม่แก้ใบจอง', () => {
  expect(f({ toName: 'ทดสอบ', amount: 700 }).booking).toBeNull()
  expect(f({ toName: 'ทดสอบ' }, [{ ...W, refundStatus: 'คืนเงินแล้ว' }]).booking).toBeNull()
})
