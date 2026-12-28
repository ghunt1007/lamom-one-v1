import { describe, it, expect } from 'vitest'
import { opsFacts, lastMonths } from './opsFacts.js'
const today = '2026-12-29', V = (status, arrivedAt) => ({ brand: 'DEEPAL', model: 'S07', status, arrivedAt })
describe('ภาพรวมการดำเนินงาน', () => {
  const f = opsFacts({ today,
    vehicles: [V('available', '2026-12-19'), V('reserved', '2026-09-01'), V('sold', '2025-01-01'), V('transit', ''), V('available', '')],
    jobs: [{ status: 'inprogress', createdAt: '2026-12-10', plate: 'กข 1', techName: 'เอก' }, { status: 'waiting_parts', createdAt: today }, { status: 'done', doneAt: '2026-12-05', labor: 500 }, { status: 'delivered', doneAt: '2026-11-05', labor: 900 }],
    bookings: [{ status: 'ส่งมอบแล้ว', cutDate: '2026-11-30', actualDeliveryDate: '2026-12-02' }, { status: 'ตัดตัวเลขรอส่งมอบ', cutDate: '2026-12-20' }, { status: 'รอไฟแนนซ์', bookingDate: '2026-12-10', custName: 'มาลี' }, { status: 'ถอนจอง', bookingDate: '2026-01-01' }],
    pos: [{ status: 'ordered', expectedDate: '2026-12-27', title: 'ป้าย' }], partPos: [{ status: 'partial', expectedDate: '2027-01-05' }, { status: 'received' }],
    parts: [{ qty: 1, minQty: 2, unitCost: 100 }, { qty: 5, unitCost: 10 }], staff: [{ id: 'a' }, { id: 'b' }, { id: 'c', status: 'resigned' }],
    attendance: [{ staffId: 'a', date: today, checkIn: '08:30' }], leaves: [{ staff: 'บี', status: 'approved', from: '2026-12-28', to: '2026-12-30' }] })
  it('รถขายแล้วและรถที่ยังไม่ถึงไม่นับอายุ', () => expect(f.stock).toEqual({ total: 4, reserved: 1, transit: 1, free: 2, avgDays: 65, over60: 1, noDate: 1 }))
  it('ศูนย์บริการ', () => expect(f.service).toEqual({ open: 2, parts: 1, noTech: 1, closed: 1, revenue: 500, pickup: 1 }))
  it('สั่งของ พนักงาน และเดือนตัดตัวเลข', () => { expect(f.supply).toEqual({ open: 2, late: 1, low: 1, value: 150 }); expect(f.team).toEqual({ total: 2, present: 1, leave: 1 }); expect(f.months.slice(-2).map(m => m.n)).toEqual([1, 1]); expect(lastMonths('2027-01-02')[0]).toBe('2026-08'); expect(f.waitHand).toBe(1) })
  it('จุดติดขัดเรียงเรื่องหนักก่อน', () => expect(f.stuck.map(x => [x.kind.slice(-4), x.days, x.bad])).toEqual([['ต็อก', 119, true], ['้าง', 19, true], ['้าง', 19, false], ['าช้า', 2, false]].map(([k, d, b], i) => [f.stuck[i].kind.slice(-4), d, b])))
})
