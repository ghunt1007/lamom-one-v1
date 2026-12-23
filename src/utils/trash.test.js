import { describe, it, expect, vi, beforeEach } from 'vitest'
const db = { rows: {}, writes: [] }
vi.mock('../core/db.js', () => {
  const live = col => (db.rows[col] || [])
  return {
    listDocs: vi.fn(async col => live(col)), listAllDocs: vi.fn(async col => live(col)),
    readDoc: vi.fn(async (col, id) => live(col).find(x => x.id === id) || null),
    updateDocData: vi.fn(async (col, id, data) => { db.writes.push([col, id, data]) }), softDelete: vi.fn(), createDoc: vi.fn(),
  }
})
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [], myEffectiveCompanyId: () => 'co' }))
const { trashRows, restoreCustomer, restoreBooking, restoreQuote } = await import('./trash.js')
const { CUSTOMER_DELETED_RESULT } = await import('./afterDelete.js')
const w = col => db.writes.filter(x => x[0] === col).map(x => x.slice(1))
beforeEach(() => { db.writes = []; db.rows = {} })
const VIN = 'LS6A0000000000001'

describe('รายการที่ลบ', () => {
  it('(2856) กู้คืนใบซ้ำที่เงินย้ายไปแล้ว → เงินไม่นับสองใบ · ใบที่รับเงินถูกลบไปด้วย = เงินยังอยู่', async () => {
    const b = { id: 'b', carriedTo: 't', status: 'ยอดจองคงค้าง', paymentVerifyStatus: 'ยืนยันแล้ว', paidSlips: [{ amount: 5000 }] }
    db.rows = { bookings: [{ id: 't' }] }
    await restoreBooking(b, [])
    expect(w('bookings')[0][1]).toMatchObject({ deleted: false, carriedTo: null, paidSlips: [], paymentVerifyStatus: '' })
    db.writes = []; db.rows = { bookings: [{ id: 't', deleted: true }] }
    await restoreBooking(b, [])
    expect('paidSlips' in w('bookings')[0][1]).toBe(false)
  })
  it('เฉพาะที่ลบ ใหม่สุดก่อน และเฉพาะที่มีสิทธิ์เห็น', () => {
    const docs = [{ id: 'a', deleted: true, deletedAt: '2026-12-01T00:00:00Z' }, { id: 'b', deleted: true, deletedAt: '2026-12-20T00:00:00Z' }, { id: 'c' }, { id: 'd', deleted: true, other: 1 }]
    expect(trashRows(docs, d => !d.other).map(d => d.id)).toEqual(['b', 'a'])
  })
  it('กู้คืนลูกค้า → นัดที่ระบบปิดให้เปิดกลับ นัดที่คนปิดเองไม่แตะ', async () => {
    db.rows.followups = [{ id: 'f1', customerId: 'c', status: 'skipped', result: CUSTOMER_DELETED_RESULT }, { id: 'f2', customerId: 'c', status: 'skipped', result: 'ไม่รับสาย' }, { id: 'f3', customerId: 'x', status: 'skipped', result: CUSTOMER_DELETED_RESULT }]
    expect(await restoreCustomer({ id: 'c' })).toEqual({ calls: 1 })
    expect(w('customers')[0]).toEqual(['c', { deleted: false, deletedAt: null, deletedBy: null, mergedInto: null }])
    expect(w('followups')).toEqual([['f1', { status: 'pending', result: '' }]])
  })
  it('กู้คืนใบจอง → รถติดจองอีกครั้ง ใบเสนอผูกคืน', async () => {
    db.rows = { vehicles: [{ id: 'v', vin: VIN, status: 'available' }], customers: [{ id: 'c', stage: 'pp' }], quotations: [{ id: 'q', status: 'sent', bookingId: null }] }
    await restoreBooking({ id: 'b', deleted: true, vin: VIN, customerId: 'c', quotationId: 'q', status: 'ยอดจองคงค้าง' }, [])
    expect(w('bookings')[0][1]).toMatchObject({ deleted: false, __fromSheet: true })
    expect(w('vehicles')).toEqual([['v', { status: 'reserved' }]])
    expect(w('customers')[0][1]).toMatchObject({ stage: 'booking', bookingId: 'b' })
    expect(w('quotations')).toEqual([['q', { status: 'accepted', bookingId: 'b' }]])
  })
  it('เลขถังไปอยู่ใบอื่นแล้ว → เตือน และไม่แตะรถ', async () => {
    db.rows.vehicles = [{ id: 'v', vin: VIN, status: 'reserved' }]
    const r = await restoreBooking({ id: 'b', vin: VIN, status: 'ยอดจองคงค้าง' }, [{ id: 'z', bookingNo: 'BK-Z', vin: VIN, status: 'ยอดจองคงค้าง' }])
    expect(r.clash.bookingNo).toBe('BK-Z')
    expect(w('vehicles')).toEqual([])
  })
  it('กู้คืนใบเสนอ → นัดตามใบนี้เปิดกลับ เฉพาะที่ปิดเพราะลบ', async () => {
    db.rows.followups = [{ id: 'f1', sourceQuotationId: 'q', status: 'done', result: 'ลบใบเสนอราคาแล้ว' }, { id: 'f2', sourceQuotationId: 'q', status: 'done', result: 'รับสาย' }]
    expect(await restoreQuote({ id: 'q' })).toEqual({ calls: 1 })
    expect(w('followups').map(x => x[0])).toEqual(['f1'])
  })
  it('ใบที่ถอนจองแล้ว → กู้แค่ใบ ไม่แตะรถและลูกค้า', async () => {
    await restoreBooking({ id: 'b', vin: VIN, customerId: 'c', status: 'ถอนจอง' }, [])
    expect(db.writes.map(x => x[0])).toEqual(['bookings'])
  })
})
