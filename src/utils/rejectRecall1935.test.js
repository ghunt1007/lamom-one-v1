import { describe, it, expect } from 'vitest'
import { buildRejectRecall } from './quoteFollowupPlan.js'
describe('buildRejectRecall (v1.0.1935)', () => {
  const q = { id: 'q1', customerId: 'c1', customerName: 'วิภา', salesperson: 'เอ', vehicleLabel: 'S07' }
  it('not ready → +30d, unreachable → +3d, others none', () => {
    expect(buildRejectRecall(q, 'ยังไม่พร้อมซื้อ', '2026-12-06')).toMatchObject({ customerId: 'c1', dueDate: '2027-01-05', status: 'pending', salesperson: 'เอ' })
    expect(buildRejectRecall(q, 'ติดต่อไม่ได้', '2026-12-06').dueDate).toBe('2026-12-09')
    expect(buildRejectRecall(q, 'ราคาสูงไป', '2026-12-06')).toBe(null)
    expect(buildRejectRecall(q, 'ยังไม่พร้อมซื้อ', '2026-12-06').sourceQuotationId).toBeUndefined()
  })
})
