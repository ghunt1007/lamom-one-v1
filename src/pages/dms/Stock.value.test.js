import { describe, it, expect, vi } from 'vitest'
vi.mock('../../core/db.js', () => ({}))
vi.mock('../../core/router.js', () => ({ navigate: () => {} }))
import { stockValueText } from './Stock.js'

describe('stockValueText', () => {
  it('ไม่มีรถพร้อมขาย', () => expect(stockValueText([])).toBe('ยังไม่มีรถพร้อมขาย'))
  it('ใส่ทุนครบ = มูลค่าตามทุน', () => expect(stockValueText([{ cost: 900000, price: 1e6 }])).toContain('(ทุน)'))
  it('ยังไม่ใส่ทุน = ตามราคาขาย ไม่ขึ้น ฿0', () => {
    const t = stockValueText([{ price: 1100000 }, { price: 1100000 }])
    expect(t).toContain('ราคาขาย'); expect(t).toContain('2,200,000'); expect(t).not.toContain('ยังไม่ใส่ทุน')
  })
  it('ใส่ทุนบางคัน บอกจำนวนที่ขาด', () => expect(stockValueText([{ price: 1e6, cost: 9e5 }, { price: 1e6 }])).toContain('ยังไม่ใส่ทุน 1 คัน'))
  it('ไม่มีราคาเลย', () => expect(stockValueText([{}])).toContain('ยังไม่ใส่ราคา'))
})
