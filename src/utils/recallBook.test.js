import { describe, it, expect } from 'vitest'
import { recallView, recallMatches, carFromBooking, missedVisit } from './recallBook.js'

const R = { id: 'r1', title: 'เบรก', brand: 'DEEPAL', model: 'S07', status: 'open', deadline: '2026-12-01', totalVehicles: 99, fixed: 50, pending: 49 }
const B = (id, x = {}) => ({ id, brand: 'DEEPAL', model: 'S07', status: 'ส่งมอบแล้ว', custName: 'ก' + id, phone: '081000000' + id, vin: 'LVIN00000000000' + id, ...x })
describe('เรียกคืนรถ', () => {
  it('นับจากรถจริง ไม่ใช้เลขที่พิมพ์ค้างในประกาศ', () => {
    const [v] = recallView([R], [{ recallId: 'r1', vStatus: 'fixed' }, { recallId: 'r1', vStatus: 'pending_contact' }, { recallId: 'r1', vStatus: 'fixed', deleted: true }], [], '2026-12-29')
    expect(v.n.fixed).toBe(1); expect(v.left).toBe(1); expect(v.late).toBe(true)
  })
  it('หารถที่ขายไปรุ่นเดียวกันที่ยังไม่อยู่ในรายชื่อ', () => {
    const cars = [{ recallId: 'r1', vin: 'lvin000000000001' }, { recallId: 'r1', bookingId: '2' }, { recallId: 'r1', owner: 'ก3', phone: '0810000003', vin: '-' }]
    const books = [B('1'), B('2'), B('3'), B('4'), B('5', { model: 'S05' }), B('6', { status: 'จอง' }), B('7', { brand: 'AION' })]
    expect(recallMatches(R, cars, books).map(b => b.id)).toEqual(['4'])
    expect(carFromBooking(R, books[3])).toMatchObject({ recallId: 'r1', bookingId: '4', vStatus: 'pending_contact', owner: 'ก4' })
  })
  it('เลยวันนัดแล้วยังไม่บันทึกผล', () => { expect(missedVisit({ vStatus: 'scheduled', appointDate: '2026-12-20' }, '2026-12-29')).toBe(true); expect(missedVisit({ vStatus: 'fixed', appointDate: '2026-12-20' }, '2026-12-29')).toBe(false) })
})
