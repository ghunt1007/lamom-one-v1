import { describe, it, expect } from 'vitest'
import { approvedDiscountFor } from './quoteLineCmd.js'
import { latestNegFor } from './customerSalesLines.js'
const negs = [
  { id: 'n1', customer: 'วิภา ทดสอบ', customerId: 'c1', phone: '0812345678', status: 'approved', discount: 30000, date: '2026-12-05', model: 'Deepal S07' },
  { id: 'n2', customer: 'วิภา อื่น', customerId: 'c2', status: 'approved', discount: 50000, date: '2026-12-06', model: 'Deepal S07' },
  { id: 'n3', customer: 'สมชาย', status: 'approved', discount: 10000, date: '2026-12-06' },
]
describe('v1.0.1992 discount matching by customer link', () => {
  it('approvedDiscountFor', () => {
    expect(approvedDiscountFor(negs, { name: 'วิภา', customerId: 'c1', today: '2026-12-07' }).id).toBe('n1')
    expect(approvedDiscountFor(negs, { name: 'วิภา', today: '2026-12-07' }).id).toBe('n2')
    expect(approvedDiscountFor(negs, { name: 'x', phone: '081-234-5678', today: '2026-12-07' }).id).toBe('n1')
    expect(approvedDiscountFor(negs, { name: 'สมชาย', customerId: 'c9', today: '2026-12-07' }).id).toBe('n3')
  })
  it('latestNegFor', () => {
    expect(latestNegFor(negs, { id: 'c1', firstName: 'วิภา' }, '2026-12-07').id).toBe('n1')
    expect(latestNegFor(negs, { id: 'c2', firstName: 'วิภา' }, '2026-12-07').id).toBe('n2')
    expect(latestNegFor(negs, { firstName: 'สมชาย' }, '2026-12-07').id).toBe('n3')
  })
})
