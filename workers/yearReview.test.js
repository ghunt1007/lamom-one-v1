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
