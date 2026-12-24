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

describe('withholdingWithBonus', () => {
  it('taxes the bonus as the yearly difference, not ×12', async () => {
    const { withholdingWithBonus, monthlyWithholding } = await import('./withholdingTax.js')
    // 30,000/เดือน → ทั้งปี 360,000 − 100,000 − 60,000 = 200,000 → ภาษี 2,500/ปี
    expect(monthlyWithholding({ income: 30000 })).toBe(208)
    // + โบนัส 60,000 → 420,000 − 100,000 − 60,000 = 260,000 → 5,500 → โบนัสเสีย 3,000
    expect(withholdingWithBonus({ income: 30000, bonus: 60000 })).toBe(208 + 3000)
    expect(withholdingWithBonus({ income: 30000 })).toBe(208)
  })
})
