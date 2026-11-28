import { describe, it, expect } from 'vitest'
import { bookingYnColumn } from './bookingYn.js'
import { parseBookingListSpec, bookingTargets, bookingListIntro } from './bookingQuestions.js'

describe('ค่าคอม Y/N + คอลัมน์ที่ยังไม่ใช้ (v1.0.1562)', () => {
  it('routes commission-paid questions to the ค่าคอม column on delivered bookings', () => {
    expect(bookingYnColumn('คันไหนยังไม่ได้จ่ายค่าคอม')).toMatchObject({ f: 'comPaid', delivered: true })
    expect(bookingYnColumn('ใครยังไม่ได้ค่าคอม')).toMatchObject({ f: 'comPaid' })
    expect(bookingYnColumn('ยังไม่ได้คอมพิวเตอร์')).toBeNull()
  })
  it('says the column is unused when no booking has Y', () => {
    const spec = parseBookingListSpec('คันไหนยังไม่ได้จ่ายค่าคอม')
    const customers = [{ id: 'c1', bookingId: 'b1' }]
    const res = bookingTargets({ customers, bookings: [{ id: 'b1', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-20' }], today: '2026-11-28', spec })
    expect(res.unused).toBe(true)
    expect(bookingListIntro(spec, res)).toContain('ยังไม่มีใบจองไหนกรอกช่อง "ค่าคอม"')
    const res2 = bookingTargets({ customers: [...customers, { id: 'c2', bookingId: 'b2' }], bookings: [{ id: 'b1', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-20' }, { id: 'b2', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-20', comPaid: 'Y' }], today: '2026-11-28', spec })
    expect(res2.list.map(x => x.b.id)).toEqual(['b1'])
  })
})
