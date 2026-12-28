import { describe, it, expect } from 'vitest'
import { priceChange } from './priceLog.js'
const m = { id: 'm', brand: 'DEEPAL', model: 'S05', basePrice: 900000, promotionPrice: null }, o = { by: 'ก', today: '2026-12-29' }
describe('ประวัติราคาจดเอง', () => {
  it('ตั้งโปรและจบโปร', () => {
    expect(priceChange(m, { ...m, promotionPrice: 850000 }, o)).toMatchObject({ model: 'DEEPAL S05', oldPrice: 900000, newPrice: 850000, change: -50000, reason: 'ตั้งราคาโปร' })
    expect(priceChange({ ...m, promotionPrice: 850000 }, m, o)).toMatchObject({ change: 50000, reason: 'จบราคาโปร' })
  })
  it('ราคาไม่เปลี่ยนไม่จด รุ่นใหม่จดเป็นราคาเริ่ม', () => {
    expect(priceChange(m, { ...m }, o)).toBe(null)
    expect(priceChange(null, m, o)).toMatchObject({ change: 0, newPrice: 900000, reason: 'เพิ่มรุ่นใหม่' })
  })
})
