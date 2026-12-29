import { describe, it, expect } from 'vitest'
import { batStatus, batteryCars, oldToCheck, oldCharger } from './evBattery.js'

describe('สุขภาพแบตรถ EV', () => {
  it('ระดับเดียวกันทุกหน้า', () => expect([100, 90, 89, 80, 79, 70, 69, 0].map(batStatus)).toEqual(['excellent', 'excellent', 'good', 'good', 'fair', 'fair', 'poor', 'poor']))
  it('คันเดียวกันรวมเป็นรายการเดียวและบอกว่าลดลงเท่าไร', () => {
    const cars = batteryCars([
      { id: '2', plate: '1กข 12', vin: 'V1', health: 91, checkDate: '2026-12-01', nextCheck: '2026-12-20' },
      oldToCheck({ id: '1', plate: '1กข-12', soh: 96, lastCheck: '2026-06-01', model: 'S07', owner: 'มาลี', originalCapacity: 79.97 }),
      { id: '3', plate: '9กก 9', health: 72, checkDate: '2026-12-02' }, { id: '4', plate: '', health: 50 }, { id: '5', plate: 'x', health: 90, deleted: true },
    ], '2026-12-29')
    expect(cars.map(c => c.id)).toEqual(['3', '2'])
    expect(cars[1]).toMatchObject({ health: 91, drop: 5, months: 6, model: 'S07', customer: 'มาลี', capacity: 79.97, late: true, status: 'excellent' })
    expect(cars[0]).toMatchObject({ drop: null, late: false })
  })
  it('ย้ายหัวชาร์จจากหน้าเดิมไม่เดากำลังไฟ', () => {
    expect(oldCharger({ name: 'D1', type: 'DC Fast', power: '120 kW', rate: 7.5, status: 'charging' })).toMatchObject({ type: 'dc_150', power: 120, rate: 7.5, status: 'available' })
    expect(oldCharger({ type: 'AC Level 2' })).toMatchObject({ type: 'ac_7', power: null, rate: null })
  })
})
