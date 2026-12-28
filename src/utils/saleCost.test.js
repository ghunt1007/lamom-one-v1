import { describe, it, expect } from 'vitest'
import { saleCost, isCostEstimated, costEstimateNote, withCostRatio, costGapText, knownGross } from './saleCost.js'

describe('saleCost', () => {
  it('uses real cost when present', () => {
    expect(saleCost({ cost: 700000, salePrice: 1000000 })).toBe(700000)
    expect(isCostEstimated({ cost: 700000, salePrice: 1000000 })).toBe(false)
  })
  it('ยังไม่กรอกต้นทุนและไม่มีคันเทียบ = ยังไม่นับกำไร (v1.0.3281)', () => {
    expect(saleCost({ salePrice: 1000000 })).toBe(1000000)
    expect(saleCost({ cost: '', salePrice: '500000' })).toBe(500000)
    expect(isCostEstimated({ salePrice: 1000000 })).toBe(true)
  })
  it('ประมาณจากคันที่กรอกแล้วของร้าน: รุ่นเดียวกันก่อน แล้วทั้งร้าน', () => {
    const r = (model, salePrice, cost) => ({ brand: 'DEEPAL', model, salePrice, cost })
    const base = [r('S05', 1000000, 940000), r('S05', 1000000, 950000), r('S05', 1000000, 960000)]
    const a = withCostRatio([...base, r('S05', 800000), r('S07', 1000000)])
    expect(saleCost(a[3])).toBe(760000); expect(saleCost(a[4])).toBe(1000000) // S07 ไม่มีคันเทียบ และทั้งร้านยังไม่ถึง 5 คัน
    expect(costGapText(a)).toBe('1 คันยังไม่ได้กรอกต้นทุนรถ ประมาณจากคันอื่นของร้านที่กรอกแล้ว · 1 คันยังไม่ได้กรอกต้นทุนรถ จึงยังไม่นับกำไรของคันนั้น')
    expect(saleCost(withCostRatio([...base, r('L07', 1000000, 900000), r('L07', 1000000, 900000), r('S07', 1000000)])[5])).toBe(940000)
    // ทุนที่พิมพ์ขาดหลัก ไม่เอามาเป็นฐาน
    expect(saleCost(withCostRatio([r('S05', 1000000, 94000), ...base, r('S05', 1000000)])[4])).toBe(950000)
  })
  it('กำไรนับเฉพาะคันที่รู้ต้นทุน', () => {
    expect(knownGross([{ salePrice: 1000000, cost: 950000 }, { salePrice: 1000000 }])).toEqual({ cost: 950000, gross: 50000, pct: 5 })
    expect(knownGross([{ salePrice: 1000000 }])).toEqual({ cost: null, gross: null, pct: null })
  })
  it('handles empty', () => {
    expect(saleCost({})).toBe(0)
    expect(saleCost(null)).toBe(0)
    expect(isCostEstimated({})).toBe(false)
  })
  it('note counts estimated rows only', () => {
    expect(costEstimateNote([{ cost: 1, salePrice: 2 }])).toBe('')
    expect(costEstimateNote([{ salePrice: 2 }, { salePrice: 3 }, { cost: 1, salePrice: 2 }])).toContain('2 คัน')
  })
})

import { hasCost, costedNote } from './saleCost.js'
describe('hasCost / costedNote (v1.0.2819)', () => {
  it('ไม่มีต้นทุนหรือราคา → ไม่คิดกำไร และบอกว่านับกี่คัน', () => {
    expect([hasCost(0, 900000), hasCost(800000, 0), hasCost(800000, 900000), hasCost(undefined, 1)]).toEqual([false, false, true, false])
    expect(costedNote([{ cost: 1, salePrice: 2 }, { salePrice: 2 }])).toContain('1/2')
    expect(costedNote([{ cost: 1, salePrice: 2 }])).toBe('')
    expect(costedNote([{ salePrice: 2 }])).toContain('ยังไม่ได้กรอกต้นทุน')
  })
})

describe('knowsCost', () => {
  it('unknown only when there is a price but no cost and no shop ratio', async () => {
    const { knowsCost } = await import('./saleCost.js')
    expect([{ salePrice: 9 }, { salePrice: 9, cost: 5 }, { salePrice: 9, costRatio: 0.9 }, {}].map(knowsCost)).toEqual([false, true, true, true])
  })
})
