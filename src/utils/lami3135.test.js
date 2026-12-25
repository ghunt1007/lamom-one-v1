// (v1.0.3135) มูลค่าสต็อก (ตามราคาขาย) · รถที่ใกล้ครบกำหนดจ่ายแบงก์ = floor plan
import { describe, it, expect } from 'vitest'
import { parseStockSpec, stockAnswer } from './stockQuestions.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('v1.0.3135', () => {
  it('stock value', () => {
    const spec = parseStockSpec('สต็อกมูลค่าเท่าไหร่', [], [])
    expect(spec.value).toBe(true)
    const vehicles = [{ brand: 'DEEPAL', model: 'S07', status: 'available', price: 1100000, cost: 999999 }, { brand: 'DEEPAL', model: 'L07', status: 'available' }, { model: 'S07', status: 'sold', price: 1 }]
    const t = stockAnswer({ vehicles, spec, today: '2026-12-25' }).text
    expect(t).toContain('2 คัน ≈ ฿1,100,000')
    expect(t).toContain('1 คันยังไม่ใส่ราคาขาย')
    expect(t).not.toContain('999,999')
    expect(parseStockSpec('สต็อกต้นทุนเท่าไหร่', [], [])).toBeNull()
  })
  it('floor plan due', () => {
    expect(parseOpsSpec('รถที่ใกล้ครบกำหนดจ่ายแบงก์')).toEqual({ kind: 'floorplan' })
    expect(parseOpsSpec('ลูกค้าครบกำหนดจ่ายแบงก์')?.kind).not.toBe('floorplan')
  })
})
