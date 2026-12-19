import { describe, it, expect } from 'vitest'
import { yearReviewText, isNewYearsDay } from './yearReview.js'

const B = [
  { status: 'ส่งมอบแล้ว', bookingDate: '2026-03-01', actualDeliveryDate: '2026-03-20', salesName: 'วิภา', brand: 'DEEPAL', model: 'S07' },
  { status: 'ส่งมอบแล้ว', bookingDate: '2026-11-02', actualDeliveryDate: '2026-11-25', salesName: 'วิภา', brand: 'DEEPAL', model: 'S07' },
  { status: 'ส่งมอบแล้ว', bookingDate: '2026-11-03', actualDeliveryDate: '2026-11-28', salesName: 'กมล', brand: 'DEEPAL', model: 'L07' },
  { status: 'รอรถ', bookingDate: '2026-12-20', salesName: 'กมล', brand: 'DEEPAL', model: 'L07' },
]
describe('yearReview', () => {
  it('only on 1 Jan', () => {
    expect(isNewYearsDay('2027-01-01')).toBe(true)
    expect(yearReviewText(B, '2027-01-02')).toBeNull()
  })
  it('summarises last year with best month and next-year target hint', () => {
    const t = yearReviewText(B, '2027-01-01')
    expect(t).toContain('สวัสดีปีใหม่ 2570 — สรุปทั้งปี 2569')
    expect(t).toContain('ส่งมอบ 3 คัน')
    expect(t).toContain('เดือนที่ขายดีสุด: พ.ย.')
    expect(t).toContain('ตั้งเป้าปี 2570')
    expect(t).not.toContain('ถึงวันนี้')
  })
  it('no data last year → nothing', () => {
    expect(yearReviewText([{ status: 'รอรถ', bookingDate: '2027-01-01' }], '2027-01-01')).toBeNull()
  })
})

import { yearEndPushLine } from './yearReview.js'
describe('yearEndPushLine', () => {
  const dl = d => ({ bookingDate: d, status: 'ส่งมอบแล้ว', cutDate: d, actualDeliveryDate: d, salesName: 'ก' })
  const rows = [dl('2026-03-01'), dl('2026-11-20'), dl('2025-05-01')]
  it('only in December', () => { expect(yearEndPushLine(rows, [], '2026-11-30')).toBe(null) })
  it('with target', () => {
    expect(yearEndPushLine(rows, [{ year: 2026, units: Array(12).fill(1) }], '2026-12-20')).toBe('🏁 อีก 11 วันปิดปี 2569: ส่งมอบ 2/12 คัน (17%) — ขาดอีก 10 คันถึงเป้าทั้งปี')
    expect(yearEndPushLine(rows, [{ year: 2026, units: [1, 1] }], '2026-12-31')).toBe('🏁 วันสุดท้ายของปี 2569: ส่งมอบแล้ว 2/2 คัน — ถึงเป้าทั้งปีแล้ว 🎉')
  })
  it('without target', () => {
    expect(yearEndPushLine(rows, [], '2026-12-20')).toBe('🏁 อีก 11 วันปิดปี 2569: ปีนี้ส่งมอบแล้ว 2 คัน (ช่วงเดียวกันปีก่อน 1)')
    expect(yearEndPushLine([], [], '2026-12-20')).toBe(null)
  })
})
