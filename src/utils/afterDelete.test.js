import { describe, it, expect, vi, beforeEach } from 'vitest'
const db = { rows: {}, writes: [] }
vi.mock('../core/db.js', () => {
  const live = col => (db.rows[col] || [])
  return {
    listDocs: vi.fn(async col => live(col)), listAllDocs: vi.fn(async col => live(col)),
    readDoc: vi.fn(async (col, id) => live(col).find(x => x.id === id) || null),
    updateDocData: vi.fn(async (col, id, data) => { db.writes.push([col, id, data]) }), softDelete: vi.fn(async (col, id) => { db.writes.push([col, id, { deleted: true }]) }), createDoc: vi.fn(),
  }
})
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [], myEffectiveCompanyId: () => 'co' }))
const { afterBookingDeleted, afterCustomerDeleted, openBookingsOf } = await import('./afterDelete.js')
const w = col => db.writes.filter(x => x[0] === col).map(x => x.slice(1))
beforeEach(() => { db.writes = []; db.rows = {} })

describe('afterDelete', () => {
  it('ลบลูกค้า → ปิดเฉพาะนัดที่ค้างของคนนั้น', async () => {
    db.rows.followups = [{ id: 'f1', customerId: 'c', status: 'pending' }, { id: 'f2', customerId: 'c', status: 'done' }, { id: 'f3', customerId: 'x', status: 'pending' }]
    expect(await afterCustomerDeleted({ id: 'c' })).toBe(1)
    expect(w('followups').map(x => [x[0], x[1].status])).toEqual([['f1', 'skipped']])
  })
  it('ลบใบจอง → คืนรถ ลูกค้ากลับไปเป็นผู้สนใจ ใบเสนอกลับไปรอตาม', async () => {
    db.rows = { vehicles: [{ id: 'v', vin: 'LS6A0000000000001', status: 'reserved' }], customers: [{ id: 'c', stage: 'booking', bookingId: 'b' }], quotations: [{ id: 'q', status: 'accepted', bookingId: 'b' }] }
    const b = { id: 'b', vin: 'LS6A0000000000001', customerId: 'c', quotationId: 'q', status: 'ยอดจองคงค้าง' }
    expect(await afterBookingDeleted(b, [b])).toEqual({ car: true, customer: true, quote: true, moved: '' })
    expect(w('vehicles')).toEqual([['v', { status: 'available' }]])
    expect(w('customers')[0][1]).toMatchObject({ stage: 'pp', bookingId: null })
    expect(w('quotations')).toEqual([['q', { status: 'sent', bookingId: null }]])
  })
  it('ลบใบที่คีย์ซ้ำ → รถไม่ถูกปล่อย ลูกค้าชี้ไปใบที่เหลือ', async () => {
    db.rows = { vehicles: [{ id: 'v', vin: 'V1V1V1V1V1V1V1V1V', status: 'reserved' }], customers: [{ id: 'c', stage: 'booking', bookingId: 'b' }] }
    const b = { id: 'b', vin: 'V1V1V1V1V1V1V1V1V', customerId: 'c', status: 'ยอดจองคงค้าง' }
    expect((await afterBookingDeleted(b, [b, { ...b, id: 'b2' }])).car).toBe(false)
    expect(w('vehicles')).toEqual([])
    expect(w('customers')).toEqual([['c', { bookingId: 'b2' }]])
  })
  it('(2850) ลบใบซ้ำ → สลิป ใบเสนอ ใบยื่นไฟแนนซ์ ไปอยู่ใบที่เหลือ', async () => {
    const b = { id: 'b', customerId: 'c', model: 'S05', quotationId: 'q', status: 'ยอดจองคงค้าง', bookingDeposit: 5000, paymentVerifyStatus: 'รอการเงินยืนยัน', paymentSlip: { amount: 5000, ref: 'A' } }
    db.rows = { bookings: [{ id: 'b2', customerId: 'c', model: 'S05', status: 'ยอดจองคงค้าง' }], quotations: [{ id: 'q', status: 'accepted', bookingId: 'b' }], finance_applications: [{ id: 'f', bookingId: 'b' }] }
    expect(await afterBookingDeleted(b, [b])).toMatchObject({ quote: false, moved: 'เงินจอง/สลิป' })
    expect(w('bookings')[0]).toMatchObject(['b2', { paymentSlip: { ref: 'A' }, quotationId: 'q' }])
    expect(w('quotations')).toEqual([['q', { bookingId: 'b2' }]])
    expect(w('finance_applications')).toEqual([['f', { bookingId: 'b2' }]])
  })
  it('ใบที่ส่งมอบแล้ว → รถไม่กลับมาขึ้นว่าพร้อมขาย', async () => {
    db.rows = { vehicles: [{ id: 'v', vin: 'V1V1V1V1V1V1V1V1V', status: 'sold' }], customers: [{ id: 'c', stage: 'delivered', bookingId: 'b' }] }
    expect(await afterBookingDeleted({ id: 'b', vin: 'V1V1V1V1V1V1V1V1V', customerId: 'c', status: 'ส่งมอบแล้ว' }, [])).toEqual({ car: false, customer: false, quote: false, moved: '' })
    expect(db.writes).toEqual([])
  })
  it('ใบจองที่ยังเปิดของลูกค้า', async () => {
    db.rows.bookings = [{ id: '1', customerId: 'c', status: 'ถอนจอง' }, { id: '2', customerId: 'c', status: 'ยอดจองคงค้าง' }, { id: '3', customerId: 'z' }]
    expect((await openBookingsOf({ id: 'c' })).map(b => b.id)).toEqual(['2'])
  })
})
