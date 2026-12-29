import { describe, it, expect } from 'vitest'
import { stepsFor, dueStep, nextStep, fillFrom } from './servicePlan.js'
import { nextServiceReminder } from './nextService.js'
const T = [{ id: 'b', brand: 'DEEPAL', model: 'S07', intervalKm: 20000, intervalMonths: 12 }, { id: 'a', brand: 'DEEPAL', model: 'S07', intervalKm: 10000, intervalMonths: 6 }, { id: 'l', brand: 'DEEPAL', model: 'S07 L', intervalKm: 15000 }, { id: 'x', brand: 'AION', model: 'V', intervalKm: 5000 }]
describe('ตารางเช็กระยะใช้กับใบงาน', () => {
  it('ตรงรุ่นเท่านั้น', () => {
    expect(stepsFor(T, { brand: 'DEEPAL', model: 'S07' }).map(s => s.id)).toEqual(['a', 'b'])
    expect(stepsFor(T, { brand: '', model: 'DEEPAL S07 L' }).map(s => s.id)).toEqual(['l'])
    expect(stepsFor(T, { brand: 'DEEPAL', model: 'L07' })).toEqual([])
    expect(stepsFor(T, { brand: 'SUZUKI', model: 'Vitara' })).toEqual([])
  })
  it('ตั้งเตือนเองต้องรุ่นเดียวกันเป๊ะ', () => { expect(stepsFor(T, { brand: 'DEEPAL', model: 'S07 Max' })).toHaveLength(2); expect(stepsFor(T, { brand: 'DEEPAL', model: 'S07 Max' }, true)).toHaveLength(0) })
  it('ระยะใกล้ไมล์ที่สุด และครั้งหน้า', () => {
    const s = stepsFor(T, { brand: 'DEEPAL', model: 'S07' })
    expect(dueStep(s, 9600).id).toBe('a'); expect(dueStep(s, 0)).toBeNull()
    expect(nextStep(s, 9600)).toEqual({ km: 20000, months: 6 }); expect(nextStep(s, 21000)).toBeNull()
  })
  it('เติมอะไหล่กับค่าแรงแยกกัน', () => {
    const f = fillFrom({ intervalKm: 10000, items: ['ตรวจทั่วไป', { name: 'กรอง', partPrice: 200, laborPrice: 50 }, { name: 'เบรก', laborPrice: 300 }] }, n => n === 'กรอง' ? { id: 'p1', name: 'กรองแอร์', unitCost: 90 } : null)
    expect(f.parts).toEqual([{ partId: 'p1', name: 'กรองแอร์', qty: 1, price: 200, cost: 90, unit: '' }]); expect(f.labor).toBe(350); expect(f.desc).toBe('เช็กระยะ 10,000 กม.: ตรวจทั่วไป, กรอง, เบรก')
  })
  it('เตือนครั้งหน้าตามตารางของรุ่น', () => {
    const r = nextServiceReminder({ type: 'service', plate: 'กข 1', mileage: 9600 }, '2026-12-29', [], [], { km: 20000, months: 12 })
    expect(r.dueDate).toBe('2027-12-29'); expect(r.detail).toContain('20,000 km หรือครบ 12 เดือน')
  })
})
