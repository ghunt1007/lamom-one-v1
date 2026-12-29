import { it, expect } from 'vitest'
import { overrideMap, withOverride } from './vehicleOverrides.js'
it('แก้ราคาครั้งที่สองที่เคยผูกผิดรหัส กลับมามีผลกับรุ่นจริง', () => {
  const m = overrideMap([
    { id: 'd2', vehicleId: 'd1', price: 920000, updatedAt: '2026-12-02T00:00:00Z' },
    { id: 'd1', vehicleId: 'S05', price: 899000, competitorPrice: 800000, updatedAt: '2026-12-01T00:00:00Z' },
    { id: 'd3', vehicleId: 'S07', price: 1, deleted: true }])
  expect(Object.keys(m)).toEqual(['S05'])
  const v = withOverride({ id: 'S05', price: 1 }, m.S05)
  expect(v).toMatchObject({ id: 'S05', price: 920000, competitorPrice: 800000, _aka: ['d1', 'd2'] })
  expect(m.S05.id).toBe('d2')
})
it('รหัสวนกันไม่ค้าง', () => { expect(Object.keys(overrideMap([{ id: 'a', vehicleId: 'b' }, { id: 'b', vehicleId: 'a' }])).length).toBeGreaterThan(0) })
