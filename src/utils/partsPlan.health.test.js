import { describe, it, expect } from 'vitest'
import { partsHealth } from './partsPlan.js'

describe('สุขภาพคลังอะไหล่', () => {
  it('หมุนต่อปี มีของพอไหม และเงินในของนิ่ง', () => {
    const rows = [
      { id: 'a', qty: 10, unitCost: 100, used: 18, lost: { qty: 2 }, lastUsed: '2026-12-20', createdAt: '2026-01-01' },
      { id: 'b', qty: 10, unitCost: 100, used: 0, lost: { qty: 0 }, createdAt: '2026-01-01' },
    ]
    expect(partsHealth(rows, '2026-12-29')).toEqual({ turns: 3.7, fill: 90, lost: 2, idlePct: 50 })
  })
  it('ข้อมูลไม่พอไม่เดา', () => {
    expect(partsHealth([{ id: 'a', qty: 5, used: 0 }], '2026-12-29')).toEqual({ turns: null, fill: null, lost: 0, idlePct: null })
  })
})
