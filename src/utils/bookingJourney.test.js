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

import { journeyStuck, journeyStuckText } from './bookingJourney.js'
describe('journeyStuck (v1.0.1584)', () => {
  const hist = [1, 2, 3, 4, 5].map(i => ({ status: 'ส่งมอบแล้ว', finStatus: 'ซื้อสด', bookingDate: '2026-10-01', cutDate: `2026-10-${String(10 + i).padStart(2, '0')}`, actualDeliveryDate: `2026-10-${String(13 + i).padStart(2, '0')}` }))
  it('flags bookings slower than the shop usual between two steps', () => {
    const slow = { status: 'ตัดตัวเลขรอส่งมอบ', finStatus: 'ซื้อสด', custName: 'ช้า', bookingDate: '2026-11-01', cutDate: '2026-11-10' }
    const ok = { status: 'ตัดตัวเลขรอส่งมอบ', finStatus: 'ซื้อสด', custName: 'ปกติ', bookingDate: '2026-11-01', cutDate: '2026-11-17' }
    const { rows, usual } = journeyStuck([...hist, slow, ok], '2026-11-19')
    expect(usual.get('ตัดตัวเลข→ส่งมอบ')).toBe(3)
    expect(rows.map(r => r.b.custName)).toEqual(['ช้า'])
    const t = journeyStuckText([...hist, slow, ok], '2026-11-19').text
    expect(t).toContain('• ช้า — ตัดตัวเลขแล้ว 9 วัน ยังไม่ส่งมอบ (ปกติ ~3 วัน)')
  })
  it('honest when not enough data', () => {
    expect(journeyStuckText([{ status: 'จองแล้ว', bookingDate: '2026-11-01' }], '2026-11-19').text).toContain('ยังน้อยเกินไป')
  })
})

import { parseOpsSpec } from './opsQuestions.js'
it('LAMI routes journeyslow (v1.0.1584)', () => {
  expect(parseOpsSpec('ใบจองไหนค้างขั้นนานผิดปกติ')).toEqual({ kind: 'journeyslow' })
  expect(parseOpsSpec('คอขวดอยู่ตรงไหน')).toEqual({ kind: 'journeyslow' })
  expect(parseOpsSpec('งานซ่อมช้ากว่าปกติ')?.kind).not.toBe('journeyslow')
})
