import { describe, it, expect } from 'vitest'
import { bookingJourney, bookingJourneyLine } from './bookingJourney.js'

const all = [
  { bookingDate: '2026-11-01', submitDate: '2026-11-03', approveDate: '2026-11-05', signDate: '2026-11-06', cutDate: '2026-11-10' },
]
describe('bookingJourney (v1.0.1582)', () => {
  it('shows reached steps with dates and the next step', () => {
    const b = { status: 'รอผลไฟแนนซ์', bookingDate: '2026-11-01', submitDate: '2026-11-03' }
    expect(bookingJourneyLine(b, all)).toBe('🧭 จอง 01/11 → ยื่นไฟแนนซ์ 03/11 → ถัดไป: อนุมัติ')
  })
  it('finance passed status counts approve as done, earlier steps implied', () => {
    const b = { status: 'รอรถ', bookingDate: '2026-11-01', signDate: '2026-11-08' }
    expect(bookingJourneyLine(b, all)).toBe('🧭 จอง 01/11 → ยื่นไฟแนนซ์ ✓ → อนุมัติ ✓ → เซ็นสัญญา 08/11 → ถัดไป: ตัดตัวเลข')
  })
  it('cash skips finance; unused columns ignored (no Allocate)', () => {
    const b = { status: 'ซื้อสดรอเบิกรถ', bookingDate: '2026-11-01' }
    expect(bookingJourney(b, all).steps.map(s => s.label)).toEqual(['จอง', 'ตัดตัวเลข', 'ส่งมอบ'])
  })
  it('delivered ends with ✅; cancelled → empty', () => {
    expect(bookingJourneyLine({ status: 'ส่งมอบแล้ว', bookingDate: '2026-11-01', actualDeliveryDate: '2026-11-20', finStatus: 'ซื้อสด' }, all)).toBe('🧭 จอง 01/11 → ตัดตัวเลข ✓ → ส่งมอบ 20/11 ✅')
    expect(bookingJourneyLine({ status: 'ถอนจอง', bookingDate: '2026-11-01' }, all)).toBe('')
  })
})
