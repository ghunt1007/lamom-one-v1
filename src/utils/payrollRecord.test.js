import { describe, it, expect } from 'vitest'
import { normPayroll, netOf } from './payrollRecord.js'
describe('normPayroll', () => {
  it('maps Payroll page records', () => {
    const s = normPayroll({ staffName: 'วิภา', month: '2026-12', base: 18000, ot: 1200, allowance: 9500, deduction: 450, ssf: 750, status: 'paid' })
    expect(s).toMatchObject({ name: 'วิภา', month: '2026-12', commission: 9500, tax: 450, sso: 750, bonus: 0, deductions: 0 })
    expect(netOf(s)).toBe(18000 + 1200 + 9500 - 450 - 750)
  })
  it('keeps old shape and never NaN', () => {
    const s = normPayroll({ name: 'ก', base: '100', commission: 5, tax: 1, sso: 2, deductions: 3, bonus: 4 })
    expect(netOf(s)).toBe(100 + 5 + 4 - 1 - 2 - 3)
    expect(netOf(normPayroll({}))).toBe(0)
    expect(normPayroll({}).status).toBe('pending')
  })
})

describe('normPayroll bonus inside allowance', () => {
  it('does not count a payroll-page bonus twice', async () => {
    const { normPayroll, netOf } = await import('./payrollRecord.js')
    const s = normPayroll({ staffName: 'เอ', base: 20000, allowance: 15000, bonus: 10000, deduction: 0, ssf: 750 })
    expect(s.commission).toBe(5000); expect(s.bonus).toBe(10000)
    expect(netOf(s)).toBe(20000 + 15000 - 750)
  })
})
