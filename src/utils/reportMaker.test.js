import { describe, it, expect } from 'vitest'
import { SUBJECTS, READY, subjectRows, makeReport, showNum, isUsable } from './reportMaker.js'

const bookings = [
  { id: '1', status: 'ส่งมอบแล้ว', salesName: 'วิภา', price: 800000, bookingDate: '2026-11-05', customerId: 'c1' },
  { id: '2', status: 'ถอนจอง', salesName: 'วิภา', price: 900000, bookingDate: '2026-12-05' },
  { id: '3', status: 'รอรถ', salesName: '', price: 700000, bookingDate: '2026-12-08' }, { id: '4', status: 'รอรถ', deleted: true, bookingDate: '2026-12-08' },
]
describe('สร้างรายงานเอง', () => {
  it('ใบจองแยกเซลส์: นับถอนจองแยก และมูลค่าไม่รวมใบที่ถอน', () => {
    const r = makeReport(subjectRows('booking', { bookings }), { subject: 'booking', by: 'salesName', nums: ['n', 'gone', 'gonePct', 'value'] })
    expect(r.groups.map(g => [g.name, g.vals])).toEqual([['วิภา', { n: 2, gone: 1, gonePct: 50, value: 800000 }], ['ไม่ระบุ', { n: 1, gone: 0, gonePct: 0, value: 700000 }]])
    expect(r.total).toEqual({ n: 3, gone: 1, gonePct: 33.3, value: 1500000 })
  })
  it('ช่วงเวลา และเดือนเรียงเก่าไปใหม่', () => {
    const rows = subjectRows('booking', { bookings })
    expect(makeReport(rows, { subject: 'booking', by: 'month', nums: ['n'] }).groups.map(g => g.name)).toEqual(['พ.ย. 69', 'ธ.ค. 69'])
    expect(makeReport(rows, { subject: 'booking', by: 'month', nums: ['n'], from: '2026-12-01', to: '2026-12-31' }).n).toBe(2)
  })
  it('ลูกค้าที่มีใบจองนับว่าจองแล้ว แม้ขั้นขายยังไม่ขยับ', () => {
    const rows = subjectRows('lead', { customers: [{ id: 'c1', stage: 'pp', source: 'facebook', createdAt: '2026-11-01' }, { id: 'c2', stage: 'lead', source: 'Facebook', createdAt: '2026-11-02' }], bookings })
    expect(makeReport(rows, { subject: 'lead', by: 'source', nums: ['n', 'booked', 'got', 'rate'] }).groups[0]).toMatchObject({ name: 'Facebook', vals: { n: 2, booked: 1, got: 1, rate: 50 } })
  })
  it('กำไรนับเฉพาะคันที่รู้ต้นทุน ไม่รู้เลย = ไม่มีตัวเลข', () => {
    const f = SUBJECTS.sold.num.profit[2]
    expect(f([{ salePrice: 100, cost: 80 }, { salePrice: 200, cost: 0 }])).toBe(20)
    expect(f([{ salePrice: 200, cost: 0 }])).toBeNull()
    expect(showNum(null, '฿')).toBe('—')
  })
  it('รายงานสำเร็จรูปใช้ได้ทุกอัน', () => expect(READY.filter(r => !isUsable(r))).toEqual([]))
})
