import { describe, it, expect } from 'vitest'
import { stockAsOf, stockSheets, stockTodo } from './stockAsOf.js'

const V = i => 'LS6A1234567890' + i
const car = (i, x = {}) => ({ id: 'v' + i, brand: 'DEEPAL', model: 'S05', vin: V(i), arrivedAt: '2026-12-01', cost: 800000, price: 900000, status: 'available', ...x })
const D = '2026-12-31'
describe('รถคงเหลือ ณ วันที่', () => {
  it('คันที่ส่งมอบหลังวันตัดยอดยังนับ คันที่ส่งก่อนไม่นับ', () => {
    const s = stockAsOf({ vehicles: [car(1), car(2, { status: 'sold' }), car(3, { status: 'sold' }), car(4, { arrivedAt: '2027-01-03' })],
      bookings: [{ vin: V(2), status: 'ส่งมอบแล้ว', actualDeliveryDate: '2027-01-02' }, { vin: V(3), status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-31' }] }, D)
    expect(s.rows.map(r => r.vin)).toEqual([V(1), V(2)])
    expect([s.back, s.total]).toEqual([1, 1600000])
  })
  it('ตัดตัวเลขแต่ยังไม่ส่งมอบ รถยังอยู่ · ใบถอนจองไม่นับเป็นขาย', () => {
    const s = stockAsOf({ vehicles: [car(1, { status: 'reserved' }), car(2)], bookings: [{ vin: V(1), status: 'ตัดตัวเลขรอส่งมอบ', cutDate: '2026-12-28' }, { vin: V(2), status: 'ถอนจอง' }] }, D)
    expect(s.rows.map(r => r.note)).toEqual(['ตัดตัวเลขแล้ว รถยังอยู่ที่ร้าน', ''])
  })
  it('ไม่รู้วันส่งมอบ = ให้ตรวจเอง ไม่เดา · ระหว่างขนส่งแยกแผ่น', () => {
    const s = stockAsOf({ vehicles: [car(1, { status: 'sold' }), car(2, { status: 'transit' }), car(3), car(5, { cost: 0 })], bookings: [{ vin: V(3), status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-20' }] }, D)
    expect([s.rows.length, s.transit.length, s.check.length, s.noCost]).toEqual([1, 1, 2, 1])
    expect(stockSheets(s).map(x => x.name)).toEqual(['รถคงเหลือ', 'รถระหว่างขนส่ง', 'รถที่ต้องตรวจเอง'])
    expect(stockTodo(s)).toHaveLength(2)
  })
  it('รถมือสอง: ยังประเมินอยู่ไม่นับ ขายหลังวันตัดยอดนับ', () => {
    const s = stockAsOf({ used: [{ brand: 'A', status: 'inspection', date: '2026-12-01' }, { brand: 'B', status: 'sold', soldDate: '2027-01-05', date: '2026-12-01', appraisal: 300000 }] }, D)
    expect([s.rows.length, s.total, s.back]).toEqual([1, 300000, 1])
  })
})
