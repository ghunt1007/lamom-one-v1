import { describe, it, expect } from 'vitest'
import { actualByMonthOf, copyPlan, planFromActual, hasPlan, yearToPlan, sum12 } from './yearPlan.js'

const rows = [
  { date: '2026-01-10', delivered: true, salePrice: 1000000, budgetUsed: 20000 },
  { date: '2026-01-20', delivered: true, salePrice: 900000 },
  { date: '2026-03-05', delivered: true, salePrice: 1200000 },
  { date: '2026-03-06', delivered: false, salePrice: 1200000 }, // ยังไม่ส่งมอบ ไม่นับ
  { date: '2025-12-31', delivered: true, salePrice: 5 },        // ปีอื่น
  null, { date: 'xx', delivered: true },
]

describe('yearPlan', () => {
  it('actual per month counts only delivered rows of that year', () => {
    const a = actualByMonthOf(rows, 2026)
    expect(a.units.slice(0, 3)).toEqual([2, 0, 1])
    expect(a.revenue[0]).toBe(1900000)
    expect(a.foc[0]).toBe(20000)
    expect(sum12(a.units)).toBe(3)
  })
  it('copy last year plan with uplift, rounded', () => {
    const p = copyPlan({ targets: Array(12).fill(9000000), units: Array(12).fill(8), focBudget: Array(12).fill(123456) }, 10)
    expect(p.targets[0]).toBe(9900000)
    expect(p.units[0]).toBe(9) // 8.8 → 9
    expect(p.focBudget[0]).toBe(120000)
    expect(copyPlan({ targets: Array(12).fill(0) }, 10)).toBeNull()
    expect(copyPlan(null)).toBeNull()
    expect(copyPlan({ units: [10, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }, 0).units[0]).toBe(10) // ไม่ปัดขึ้นเกินเมื่อ 0%
  })
  it('plan from actual fills empty months with average', () => {
    const p = planFromActual(actualByMonthOf(rows, 2026), 10)
    expect(p.units[0]).toBe(3) // 2 × 1.1 = 2.2 → 3
    expect(p.units[2]).toBe(2) // 1.1 → 2
    expect(p.units[5]).toBe(2) // เฉลี่ย 1.5 × 1.1 = 1.65 → 2
    expect(p.targets[0]).toBe(2090000)
    expect(p.filled).toBe(10)
    expect(planFromActual({ units: Array(12).fill(0) })).toBeNull()
  })
  it('hasPlan and season', () => {
    expect(hasPlan({ targets: Array(12).fill(0), units: [0, 1] })).toBe(true)
    expect(hasPlan({ targets: Array(12).fill(0) })).toBe(false)
    expect(yearToPlan('2026-12-20')).toBe(2027)
    expect(yearToPlan('2027-01-03')).toBe(2027)
    expect(yearToPlan('2027-02-28')).toBe(2027)
    expect(yearToPlan('2027-06-01')).toBeNull()
  })
})

import { splitMonthly } from './yearPlan.js'
describe('splitMonthly', () => {
  it('sums exactly to the month total by share', () => {
    expect(splitMonthly(10, { a: 6, b: 3, c: 1 })).toEqual({ a: 6, b: 3, c: 1 })
    const r = splitMonthly(7, { a: 1, b: 1, c: 1 })
    expect(Object.values(r).reduce((x, y) => x + y, 0)).toBe(7)
    expect(splitMonthly(5, { a: 0, b: 0 })).toEqual({ a: 3, b: 2 })
    expect(splitMonthly(0, { a: 1 })).toEqual({ a: 0 })
    expect(splitMonthly(3, {})).toEqual({})
  })
})
