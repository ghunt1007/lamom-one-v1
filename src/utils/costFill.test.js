import { it, expect } from 'vitest'
import { missingCost, checkCost } from './costFill.js'
it('คันที่ขายแล้วแต่ยังไม่มีต้นทุน (v1.0.3281)', () => {
  const b = (id, o) => ({ id, price: 800000, status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-01', ...o })
  const rows = [b('a', {}), b('b', { cost: 700000 }), b('c', { status: 'ถอนจอง' }), b('d', { status: 'รอรถ' }), b('e', { vin: 'LVTDB123456789012' }), b('f', { actualDeliveryDate: '2026-12-20' }), b('g', { price: 0 })]
  expect(missingCost(rows, [{ vin: 'LVTDB123456789012', cost: 720000 }]).map(x => x.id)).toEqual(['f', 'a'])
})
it('กันตัวเลขตกหลัก/เกินหลัก', () => {
  expect(checkCost('', 800000)).toBeNull(); expect(checkCost('760,000', 800000)).toEqual({ cost: 760000 })
  expect(checkCost('76000', 800000).bad).toContain('ตกหลัก'); expect(checkCost('7600000', 800000).bad).toContain('เกินหลัก'); expect(checkCost('abc', 800000).bad).toBeTruthy()
})
