import { describe, it, expect } from 'vitest'
import { keyBoard, carsWithoutKey, keyMove } from './keyBoard.js'
const now = new Date('2026-12-29T05:00:00Z').getTime()
describe('ตู้กุญแจ', () => {
  const keys = [{ id: '1', slot: 'A10', status: 'in_cabinet', vin: 'lv-1' }, { id: '2', slot: 'A2', status: 'in_cabinet' }, { id: '3', slot: 'B1', status: 'checked_out', since: '2026-12-28T01:00:00Z' }, { id: '4', slot: 'C1', status: 'missing' }]
  it('เรียงเรื่องที่ต้องตามก่อน แล้วตามเลขช่อง', () => { const b = keyBoard(keys, [{ vin: 'LV1', status: 'sold' }], now); expect(b.list.map(k => k.id)).toEqual(['4', '3', '2', '1']); expect([b.long, b.sold]).toEqual([1, 1]) })
  it('รถที่ยังไม่มีกุญแจ', () => expect(carsWithoutKey([{ vin: 'LV1' }, { vin: 'LV2' }, { vin: 'LV3', status: 'sold' }, {}], keys).map(c => c.vin)).toEqual(['LV2']))
  it('ย้ายกุญแจเก็บประวัติ และหายไม่ล้างเวลาที่เบิก', () => { const p = keyMove(keys[2], 'missing', { holder: 'เอก', by: 'บี' }); expect(p.since).toBe('2026-12-28T01:00:00Z'); expect(p.log).toHaveLength(1); expect(keyMove(keys[2], 'in_cabinet').holder).toBeNull() })
})
