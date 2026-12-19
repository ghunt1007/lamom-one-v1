import { describe, it, expect } from 'vitest'
import { annualPit, monthlyWithholding } from './withholdingTax.js'
describe('v1.0.2451 salary withholding estimate', () => {
  it('progressive brackets', () => {
    expect(annualPit(150000)).toBe(0)
    expect(annualPit(300000)).toBe(7500)
    expect(annualPit(500000)).toBe(27500)
    expect(annualPit(1000000)).toBe(27500 + 37500 + 50000)
  })
  it('monthly estimate: 30,000/month with SSO 875', () => {
    // 360,000 − 100,000 − 60,000 − 10,500 = 189,500 → (189,500−150,000)×5% = 1,975 → /12 = 165
    expect(monthlyWithholding({ income: 30000, ssf: 875 })).toBe(165)
  })
  it('low income → 0', () => {
    expect(monthlyWithholding({ income: 18000, ssf: 875 })).toBe(0)
    expect(monthlyWithholding({ income: 0 })).toBe(0)
  })
})
