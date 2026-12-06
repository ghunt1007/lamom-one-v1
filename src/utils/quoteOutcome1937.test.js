import { describe, it, expect } from 'vitest'
import { parseQuoteSpec, quoteOutcomeText, quoteStats, quoteBriefText } from './quoteQuestions.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('quote outcome questions (v1.0.1937)', () => {
  it('parse', () => {
    expect(parseQuoteSpec('ใบเสนอราคาปิดได้กี่เปอร์เซ็นต์')).toEqual({ focus: 'outcome', bySeller: false })
    expect(parseQuoteSpec('ใครปิดใบเสนอได้เยอะสุด')).toEqual({ focus: 'outcome', bySeller: true })
    expect(parseOpsSpec('ใบเสนอราคาปิดได้กี่เปอร์เซ็นต์')).toBe(null)
    expect(parseOpsSpec('อัตราปิดการขาย')).toMatchObject({ kind: 'closerate' })
    expect(parseQuoteSpec('ใบเสนอราคาค้างกี่ใบ')).toEqual({ focus: 'all' })
  })
  it('text', () => {
    const quotes = [
      { status: 'accepted', salesperson: 'เอ', createdDate: '2026-12-01' },
      { status: 'sent', bookingId: 'sheet', salesperson: 'เอ', createdDate: '2026-12-02' },
      { status: 'rejected', rejectReason: 'ราคาสูงไป', salesperson: 'บี', createdDate: '2026-12-03' },
      { status: 'sent', salesperson: 'บี', createdDate: '2026-12-04' },
      { status: 'rejected', salesperson: 'บี', createdDate: '2026-01-04' },
    ]
    const t = quoteOutcomeText(quotes, '2026-12-06', { bySeller: true })
    expect(t).toContain('ออก 4 ใบ')
    expect(t).toContain('✅ ตกลง/จองแล้ว 2 · ❌ ไม่เอา 1 · ⏳ ยังรอ 1')
    expect(t).toContain('🎯 ปิดได้ 67%')
    expect(t).toContain('เหตุผลที่ไม่เอา: ราคาสูงไป 1')
    expect(t).toContain('• เอ: 2/2 ใบ · ปิดได้ 100%')
    expect(quoteBriefText(quoteStats({ quotes, today: '2026-12-06' }), { focus: 'outcome' })).toContain('ออก 4 ใบ')
    expect(quoteOutcomeText([], '2026-12-06')).toContain('ยังไม่มีใบเสนอราคา')
  })
})

import { quoteFollowItems as qfi1951 } from './quoteQuestions.js'
describe('quoteFollowItems skips quotes with a future follow-up (v1.0.1951)', () => {
  it('quiet quote with future call is not listed', () => {
    const qs = [{ id: 'q1', status: 'sent', sentDate: '2026-11-25', createdDate: '2026-11-25', validUntil: '2026-12-25', customerName: 'ก' }]
    expect(qfi1951(qs, '2026-12-06').map(q => q._why)).toEqual(['quiet'])
    expect(qfi1951(qs, '2026-12-06', { followups: [{ sourceQuotationId: 'q1', status: 'pending', dueDate: '2026-12-09' }] })).toEqual([])
    expect(qfi1951(qs, '2026-12-06', { followups: [{ sourceQuotationId: 'q1', status: 'pending', dueDate: '2026-12-06' }] }).length).toBe(1)
  })
})
