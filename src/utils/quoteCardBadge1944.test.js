import { describe, it, expect } from 'vitest'
import { quotesByCustomer, quoteCardBadge } from './customerSalesLines.js'

describe('quoteCardBadge (v1.0.1944)', () => {
  const qs = [
    { id: 'a', customerId: 'c1', status: 'sent', createdDate: '2026-11-28', vehicleLabel: 'S07' },
    { id: 'b', phone: '081-234-5678', status: 'draft', createdDate: '2026-12-05' },
    { id: 'c', customerId: 'c1', phone: '0812345678', status: 'rejected', createdDate: '2026-11-01', deleted: true },
  ]
  const of = quotesByCustomer(qs)
  it('matches by id or phone, newest first, no dupes', () => {
    expect(of({ id: 'c1', phone: '+66 81 234 5678' }).map(q => q.id)).toEqual(['b', 'a'])
    expect(of({ id: 'x' })).toEqual([])
  })
  it('badges by status', () => {
    expect(quoteCardBadge(of({ id: 'c1' }), '2026-12-06')).toMatchObject({ text: '📄 ส่งแล้ว 8 วัน', color: 'warning' })
    expect(quoteCardBadge([{ status: 'sent', createdDate: '2026-12-05' }], '2026-12-06')).toMatchObject({ text: '📄 ส่งแล้ว 1 วัน', color: 'primary' })
    expect(quoteCardBadge([{ status: 'sent', createdDate: '2026-11-01', validUntil: '2026-12-01' }], '2026-12-06').text).toBe('⌛ ใบเสนอหมดอายุ')
    expect(quoteCardBadge([{ status: 'draft' }], '2026-12-06').text).toBe('📄 ร่างยังไม่ส่ง')
    expect(quoteCardBadge([{ status: 'accepted' }], '2026-12-06').text).toBe('✅ ตกลงแล้ว รอจอง')
    expect(quoteCardBadge([{ status: 'accepted', bookingId: 'b1' }], '2026-12-06')).toBe(null)
    expect(quoteCardBadge([], '2026-12-06')).toBe(null)
  })
})
