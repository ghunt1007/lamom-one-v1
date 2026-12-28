import { describe, it, expect } from 'vitest'
import { estimateTotals, jobFromEstimate } from './estimateMath.js'
import { jobTotal } from './partsFlow.js'
describe('ใบประเมินราคาซ่อม (v1.0.3267)', () => {
  const parts = [{ partId: 'p', name: 'ผ้าเบรก', qty: 2, price: 1000 }]
  it('รวม ส่วนลด VAT', () => {
    expect(estimateTotals({ parts, hours: 2, rate: 500, discount: 10 })).toEqual({ partsTotal: 2000, laborTotal: 1000, subtotal: 3000, discountAmt: 300, vat: 189, grand: 2889 })
    expect(estimateTotals({ parts, vatOn: false }).grand).toBe(2000)
  })
  it('เปิดใบงานจากใบประเมิน ยอดก่อน VAT ตรงกัน แม้ส่วนลดมากกว่าค่าแรง', () => {
    for (const [hours, discount] of [[2, 10], [0, 10], [1, 50]]) {
      const t = estimateTotals({ parts, hours, rate: 500, discount })
      const j = jobFromEstimate({ id: 'e1', customer: 'ก', items: parts, ...t })
      expect(jobTotal(j)).toBeCloseTo(t.subtotal - t.discountAmt, 0)
      expect(j.parts[0].partId).toBe('p')
    }
  })
})
