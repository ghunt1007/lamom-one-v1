import { describe, it, expect } from 'vitest'
import { ssoCeiling, ssoEmployee, ssoMax } from './socialSecurity.js'
describe('v1.0.2447 social security contribution', () => {
  it('ceiling by year (CE or BE)', () => {
    expect(ssoCeiling(2025)).toBe(15000); expect(ssoCeiling(2026)).toBe(17500); expect(ssoCeiling(2570)).toBe(17500)
    expect(ssoCeiling(2029)).toBe(20000); expect(ssoCeiling(2032)).toBe(23000)
  })
  it('5% of wage between floor and ceiling', () => {
    expect(ssoEmployee(18000, 2027)).toBe(875)
    expect(ssoEmployee(18000, 2025)).toBe(750)
    expect(ssoEmployee(12000, 2027)).toBe(600)
    expect(ssoEmployee(1000, 2027)).toBe(83)
    expect(ssoEmployee(0, 2027)).toBe(0)
    expect(ssoMax(2027)).toBe(875)
  })
})
