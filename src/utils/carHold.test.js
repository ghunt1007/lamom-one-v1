import { describe, it, expect } from 'vitest'
import { holdRows, holdPatch, releasePatch, holdText } from './carHold.js'
const T = '2026-12-29', V = (id, x = {}) => ({ id, brand: 'DEEPAL', model: 'S07', status: 'available', vin: 'LVIN0000' + id, ...x })
describe('กันรถให้ลูกค้า', () => {
  it('ใช้รถจริงในสต็อก แยกหมดเวลา กันอยู่ มีใบจอง ว่าง และไม่เอารถขายแล้ว', () => {
    const r = holdRows({ today: T, vehicles: [V('1'), V('2', { status: 'sold' }), V('3', { status: 'reserved', hold: { customer: 'ก', until: '2026-12-28' } }), V('4', { status: 'reserved', hold: { customer: 'ข', until: T } }), V('5')], bookings: [{ vin: 'lvin00005', status: 'รอส่งมอบ' }, { vin: 'LVIN00001', status: 'ถอนจอง' }], old: [{ id: 'o', status: 'locked' }, { id: 'p', status: 'available' }] })
    expect(r.cars.map(c => [c.v.id, c.state])).toEqual([['3', 'expired'], ['4', 'held'], ['5', 'booked'], ['1', 'free']]); expect(r.old).toHaveLength(1)
  })
  it('ปล่อยรถแล้วกลับไปสถานะเดิม', () => {
    const p = holdPatch(V('1', { status: 'transit' }), { customer: 'ก', until: T })
    expect(p.status).toBe('reserved'); expect(releasePatch({ ...V('1'), ...p })).toEqual({ hold: null, status: 'transit' })
    expect(releasePatch({ ...V('1'), ...p }, true)).toEqual({ hold: null }); expect(holdText(p.hold)).toBe('🔐 กันให้ ก ถึง 29/12')
  })
})
