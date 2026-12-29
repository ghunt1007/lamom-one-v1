import { describe, it, expect } from 'vitest'
import { owedToUs, brokenPromises } from './owedToUs.js'

const T = '2026-12-29'
describe('เงินที่คนอื่นค้างร้าน', () => {
  it('รวมจากทุกที่ ที่เลยกำหนดขึ้นก่อน', () => {
    const r = owedToUs({
      invoices: [{ type: 'invoice', items: [{ qty: 1, price: 1000 }], dueDate: '2026-12-20', status: 'sent' }, { type: 'invoice', items: [{ qty: 1, price: 9 }], status: 'paid' }],
      bookings: [{ id: 1, status: 'ส่งมอบแล้ว', payType: 'finance', financeAmount: 500000, financeCo: 'ก', comFinance: 4000, actualDeliveryDate: '2026-12-27', cutDate: '2026-12-27' }],
      claims: [{ status: 'approved', partCost: 3000, submitted: '2026-10-01', approvedAt: '2026-11-01' }, { status: 'reimbursed', partCost: 1 }],
    }, T)
    expect(r.rows.map(x => [x.key, x.n, x.sum, x.days, x.late])).toEqual([['warranty', 1, 3000, 58, true], ['invoice', 1, 1000, 9, true], ['car', 1, 500000, 2, false], ['comm', 1, 4000, 2, false]])
    expect(r.total).toBe(508000)
    expect(owedToUs({}, T)).toEqual({ rows: [], total: 0 })
  })
  it('ผิดนัดจ่าย', () => {
    const d = { contactLog: [{ date: '2026-12-01', promise: '2026-12-05' }, { date: '2026-12-06', promise: '2026-12-10' }, { date: '2026-12-28', promise: '2026-12-31' }], payments: [{ date: '2026-12-09', amount: 1 }] }
    expect(brokenPromises(d, T)).toBe(1)
  })
})
