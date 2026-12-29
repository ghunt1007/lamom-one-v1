import { describe, it, expect } from 'vitest'
import { monthEndProfit } from './breakEven.js'

describe('คาดกำไรสิ้นเดือน', () => {
  const v = { fixed: 300000, gross: 50000, service: 20000, actual: 2 }
  it('ใช้คาดส่งมอบทั้งเดือน ไม่ใช่แค่ที่ขายแล้ว', () => {
    expect(monthEndProfit(v, { expected: 5, worst: 3, best: 7 })).toEqual({ cars: 5, low: 3, high: 7, profit: -30000, min: -130000, max: 70000, short: 1 })
  })
  it('ข้อมูลไม่พอไม่เดา', () => {
    expect(monthEndProfit({ gross: 1 }, { expected: 5 })).toBe(null); expect(monthEndProfit(v, null)).toBe(null)
  })
})
