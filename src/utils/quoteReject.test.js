import { describe, it, expect } from 'vitest'
import { quoteRejectPatch, quoteFollowItems, QUOTE_LOST_REASONS } from './quoteQuestions.js'
describe('quote rejected (v1.0.1894)', () => {
  it('patch', () => {
    expect(quoteRejectPatch('ราคาสูงไป', ' แพงกว่า BYD ', '2026-12-06')).toEqual({ status: 'rejected', rejectReason: 'ราคาสูงไป', rejectNote: 'แพงกว่า BYD', rejectedAt: '2026-12-06' })
    expect(quoteRejectPatch('').rejectReason).toBe('อื่นๆ')
    expect(QUOTE_LOST_REASONS).toContain('ไฟแนนซ์ไม่ผ่าน')
  })
  it('rejected quotes are no longer chased', () => {
    const q = { id: 'x', status: 'sent', sentDate: '2026-11-20', validUntil: '2026-12-20', customerName: 'ก' }
    expect(quoteFollowItems([q], '2026-12-06')).toHaveLength(1)
    expect(quoteFollowItems([{ ...q, ...quoteRejectPatch('ราคาสูงไป') }], '2026-12-06')).toHaveLength(0)
  })
})
