import { describe, it, expect } from 'vitest'
import { quoteFollowItems } from './quoteQuestions.js'

describe('v1.0.1981 lost customers drop out of quote chase', () => {
  const quotes = [
    { id: 'a', customerId: 'c1', customerName: 'วิภา', status: 'sent', sentDate: '2026-11-20', createdDate: '2026-11-20', validUntil: '2026-12-31' },
    { id: 'b', phone: '081-234-5678', customerName: 'สมชาย', status: 'sent', sentDate: '2026-11-20', createdDate: '2026-11-20', validUntil: '2026-12-31' },
    { id: 'c', customerName: 'มานี', status: 'sent', sentDate: '2026-11-20', createdDate: '2026-11-20', validUntil: '2026-12-31' },
  ]
  it('filters by id and phone', () => {
    const customers = [{ id: 'c1', isLost: true }, { id: 'c2', phone: '0812345678', isLost: true }]
    expect(quoteFollowItems(quotes, '2026-12-07', { customers }).map(q => q.id)).toEqual(['c'])
    expect(quoteFollowItems(quotes, '2026-12-07', {}).map(q => q.id).sort()).toEqual(['a', 'b', 'c'])
  })
})
