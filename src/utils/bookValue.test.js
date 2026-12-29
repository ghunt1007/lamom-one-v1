import { expect, test } from 'vitest'
import { bookValue, depreciationOf, overCap, taxNote, disposeGain } from './bookValue.js'
const a = { cost: 120000, usefulLife: 5, purchaseDate: '2024-01-01', depMethod: 'sl' }
test('เหลือ 1 บาทเมื่อครบอายุ ทั้งสองวิธี', () => {
  expect(bookValue(a, '2026-07-02')).toBeGreaterThan(59000); expect(bookValue(a, '2026-07-02')).toBeLessThan(61000)
  expect(bookValue(a, '2032-01-01')).toBe(1)
  const db = { ...a, depMethod: 'db' }
  expect(bookValue(db, '2025-01-01')).toBeLessThan(73000)
  expect(bookValue(db, '2032-01-01')).toBe(1)
})
test('ขายแล้วหยุดคิดค่าเสื่อม และรู้กำไรขาดทุน', () => {
  const s = { ...a, disposeDate: '2025-12-31', disposePrice: 80000 }
  expect(depreciationOf([s], '2026-02')).toEqual([])
  expect(depreciationOf([s], '2025-12')).toHaveLength(1)
  expect(disposeGain(s)).toBeCloseTo(80000 - bookValue(a, '2025-12-31'), 5)
})
test('รถยนต์นั่งเกิน 1 ล้านบาท ส่วนเกินหักภาษีไม่ได้', () => {
  expect(overCap({ cat: 'car', cost: 2e6 }, 30000)).toBe(15000)
  expect(overCap({ cat: 'vehicle', cost: 2e6 }, 30000)).toBe(0)
  expect(taxNote({ cat: 'it', usefulLife: 3 })).toBe('')
  expect(taxNote({ cat: 'equipment', usefulLife: 3 })).toContain('5 ปี')
})
