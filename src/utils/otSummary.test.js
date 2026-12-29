import { describe, it, expect } from 'vitest'
import { otSummarySpec, otSummaryText } from './approvals.js'
import { parseOpsSpec } from './opsQuestions.js'
describe('OT summary (v1.0.1856)', () => {
  it('spec', () => {
    expect(otSummarySpec('OT เดือนนี้')).toEqual({ prev: false })
    expect(otSummarySpec('ใครทำ OT เยอะสุด')).toEqual({ prev: false })
    expect(otSummarySpec('โอทีเดือนที่แล้วรวมกี่ชั่วโมง')).toEqual({ prev: true })
    expect(otSummarySpec('ขอ OT วันนี้ 2 ชม.')).toBe(null)
    expect(otSummarySpec('OT')).toBe(null)
    expect(otSummarySpec('OT ที่ขอไปอนุมัติยัง')).toBe(null)
    expect(parseOpsSpec('OT เดือนนี้')).toMatchObject({ kind: 'otsum' })
  })
  it('text', () => {
    const rows = [{ staff: 'เอ', hours: 30, hourlyRate: 100, date: '2026-12-02', status: 'approved' }, { staff: 'เอ', hours: 10, hourlyRate: 100, date: '2026-12-03', status: 'pending' },
      { staff: 'บี', hours: 2, hourlyRate: 0, date: '2026-12-04', status: 'paid' }, { staff: 'ซี', hours: 5, date: '2026-12-04', status: 'rejected' }, { staff: 'ดี', hours: 5, date: '2026-11-04', status: 'approved' }]
    const t = otSummaryText(rows, '2026-12')
    expect(t.split('\n')[0]).toBe('⏱ OT เดือนนี้: 42 ชม. · 2 คน · ค่า OT ประมาณ ฿6,000 (รออนุมัติ 10 ชม.)')
    expect(t).toContain('1. เอ — 40 ชม. · ฿6,000 · ⏳ 10 ⚠️ มีสัปดาห์ที่ทำ 40 ชม. เกินกฎหมาย 36 ชม.')
    expect(otSummaryText([{ staff: 'เอ', hours: 20, date: '2026-12-02', status: 'approved' }, { staff: 'เอ', hours: 20, date: '2026-12-09', status: 'approved' }], '2026-12')).not.toContain('เกินกฎหมาย')
    expect(otSummaryText([], '2026-12')).toBe('⏱ OT เดือนนี้: ยังไม่มีรายการ')
  })
})
