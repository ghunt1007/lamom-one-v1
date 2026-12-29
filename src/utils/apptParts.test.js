import { describe, it, expect } from 'vitest'
import { apptParts, stepOf } from './apptParts.js'
const schedules = [{ brand: 'DEEPAL', model: 'S07', intervalKm: 10000, items: [{ name: 'กรองแอร์', partPrice: 200 }, { name: 'น้ำยาพิเศษ', partPrice: 90 }, { name: 'ตรวจเบรก', laborPrice: 300 }] }]
const stock = [{ id: 'p1', name: 'กรองแอร์', qty: 1 }]
const ap = (id, date, x = {}) => ({ id, date, time: '09:00', model: 'DEEPAL S07', type: 'เช็กระยะ 10,000 km', status: 'scheduled', ...x })
describe('เตรียมอะไหล่ก่อนนัด', () => {
  it('นัดก่อนได้ของก่อน คันหลังขาด หักของที่สั่งแล้ว', () => {
    const r = apptParts({ appts: [ap('b', '2026-12-31'), ap('a', '2026-12-30'), ap('c', '2027-01-20'), ap('d', '2026-12-30', { status: 'cancelled' })], schedules, stock, today: '2026-12-29' })
    expect(r.byAppt.get('a').short).toEqual([]); expect(r.byAppt.get('b').short).toEqual(['กรองแอร์'])
    expect(r.byAppt.get('a').unknown).toEqual(['น้ำยาพิเศษ']); expect(r.byAppt.size).toBe(2)
    expect(r.buy).toMatchObject([{ need: 2, qty: 1, order: 1 }])
    const o = apptParts({ appts: [ap('b', '2026-12-31'), ap('a', '2026-12-30')], schedules, stock, today: '2026-12-29', orders: [{ status: 'ordered', items: [{ name: 'กรองแอร์', qty: 3 }] }] })
    expect(o.buy[0]).toMatchObject({ coming: 3, order: 0 })
  })
  it('ระยะไม่ตรงตาราง รุ่นไม่มีตาราง หรือไม่ใช่เช็กระยะ = ไม่เดา', () => {
    expect(stepOf(ap('x', '', { type: 'เช็กระยะ 20,000 km' }), schedules)).toBe(null)
    expect(stepOf(ap('x', '', { model: 'SWIFT' }), schedules)).toBe(null)
    expect(stepOf(ap('x', '', { type: 'แก้ไขปัญหา / ซ่อม' }), schedules)).toBe(null)
    expect(stepOf(ap('x', '', { type: 'เช็กระยะ', km: 9800 }), schedules)).toBeTruthy()
  })
})
