import { describe, it, expect } from 'vitest'
import { carYearCE, isOldYearStock } from './stockYear.js'
describe('stockYear', () => {
  it('reads CE or BE year', () => {
    expect(carYearCE({ year: 2026 })).toBe(2026)
    expect(carYearCE({ year: '2569' })).toBe(2026)
    expect(carYearCE({})).toBe(null)
    expect(carYearCE({ year: 0 })).toBe(null)
  })
  it('old-year = available and year before this year', () => {
    expect(isOldYearStock({ status: 'available', year: 2026 }, '2027-01-03')).toBe(true)
    expect(isOldYearStock({ status: 'available', year: 2569 }, '2027-01-03')).toBe(true)
    expect(isOldYearStock({ status: 'available', year: 2027 }, '2027-01-03')).toBe(false)
    expect(isOldYearStock({ status: 'sold', year: 2025 }, '2027-01-03')).toBe(false)
    expect(isOldYearStock({ status: 'available' }, '2027-01-03')).toBe(false)
  })
})
