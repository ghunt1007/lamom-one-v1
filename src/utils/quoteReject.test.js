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

import { discountNotice } from './discountApproval.js'
describe('discountNotice approved → quote hint (v1.0.1905)', () => {
  it('adds LINE quote command', () => {
    expect(discountNotice({ status: 'approved', customer: 'คุณวิภา ทดสอบ', model: 'S07', discount: 30000, discPct: 3, offerPrice: 970000 }).body).toContain('ออกใบเสนอ วิภา S07')
    expect(discountNotice({ status: 'rejected', customer: 'วิภา', model: 'S07' }).body).not.toContain('ออกใบเสนอ')
  })
})
