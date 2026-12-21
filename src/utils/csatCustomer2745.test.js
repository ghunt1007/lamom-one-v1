import { describe, it, expect } from 'vitest'
import { csatOfCustomer, csatCustomerLine } from './csatStats.js'

describe('v1.0.2745 latest CSAT of a customer', () => {
  const rows = [
    { customerId: 'c1', csat: 5, date: '2026-12-01T00:00:00Z' },
    { phone: '081-111-1111', csat: 2, comment: 'รอนาน', date: '2026-12-20T00:00:00Z' },
    { customerId: 'c2', csat: 1, date: '2026-12-21T00:00:00Z' },
    { customerId: 'c1', csat: 4, date: '2026-12-22T00:00:00Z', deleted: true },
  ]
  it('matches by id or phone, latest first', () => {
    const x = csatOfCustomer(rows, { id: 'c1', phone: '0811111111' })
    expect(x).toMatchObject({ csat: 2, comment: 'รอนาน', date: '2026-12-20', low: true, count: 2 })
    expect(csatCustomerLine(x)).toBe('⭐ ความพึงพอใจล่าสุด ★★☆☆☆ 2/5 · 2026-12-20 · "รอนาน" (ประเมิน 2 ครั้ง) — ⚠️ คะแนนต่ำ ดูแลเป็นพิเศษ')
    expect(csatOfCustomer(rows, { id: 'zz', phone: '' })).toBeNull()
    expect(csatCustomerLine(null)).toBe('')
  })
})
