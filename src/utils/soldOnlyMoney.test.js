import { describe, it, expect } from 'vitest'
import { vatAnswer, moneyMonthAnswer } from './opsQuestions.js'

const sales = [
  { date: '2026-12-10', salePrice: 1070000, cost: 0, delivered: true },
  { date: '2026-12-12', salePrice: 1070000, cost: 0, delivered: false }, // ใบจองยังรอรถ
]
describe('รายได้/VAT ไม่นับใบจองที่ยังไม่ส่งมอบ (v1.0.3250)', () => {
  it('VAT เดือนนี้นับ 1 คัน', () => {
    const r = vatAnswer({ sales, today: '2026-12-28' })
    expect(r.n).toBe(1)
    expect(r.text).toContain('70,000')
  })
  it('กำไรเดือนนี้นับ 1 คัน', () => {
    const r = moneyMonthAnswer({ sales, today: '2026-12-28', kind: 'profit', saleCost: x => Number(x.cost) || 0 })
    expect(r.text).toContain('1 คัน')
  })
})
