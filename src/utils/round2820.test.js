// (v1.0.2820) รายการที่ลบแล้วไม่ถูกนับในคำตอบ และ "ยอดขาย...เป็นเงินเดือนนี้" ไม่ใช่คำถามเงินเดือน
import { describe, it, expect } from 'vitest'
import { payrollAnswer, parseOpsSpec } from './opsQuestions.js'
import { deliveredRows, sellerDeliveries } from './sellerDeliveries.js'
describe('round 2820', () => {
  it('เงินเดือนไม่นับรายการที่ลบ', () => {
    const r = { month: '2026-12', base: 20000 }
    expect(payrollAnswer([r, { ...r, deleted: true }], { month: '2026-12' }).n).toBe(1)
  })
  it('รถส่งมอบไม่นับใบที่ลบ', () => {
    const b = { salesName: 'วิภา', status: 'ส่งมอบแล้ว', deliveryDate: '2026-11-10', actualDeliveryDate: '2026-11-10' }
    expect(deliveredRows([b, { ...b, deleted: true }], { year: 2026, month: 10 }).length).toBe(1)
    expect(JSON.stringify(sellerDeliveries([b, { ...b, deleted: true }]))).toBe(JSON.stringify(sellerDeliveries([b])))
  })
  it('แยกยอดขายออกจากเงินเดือน', () => {
    expect(parseOpsSpec('ยอดขายรวมเป็นเงินเดือนนี้')?.kind).toBe('profit')
    expect(parseOpsSpec('เงินเดือนเดือนนี้รวมเท่าไหร่')?.kind).toBe('payroll')
  })
})
