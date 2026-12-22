import { describe, it, expect, vi, beforeEach } from 'vitest'
const calls = []
let rows = {}
vi.mock('../core/db.js', () => ({
  createDoc: vi.fn(async (c, d) => { calls.push(['create', c, d]); return 'x' }),
  listDocs: vi.fn(async c => rows[c] || []),
  softDelete: vi.fn(async (c, id) => { calls.push(['delete', c, id]) }),
  updateDocData: vi.fn(async (c, id, d) => { calls.push(['update', c, id, d]) }),
}))
vi.mock('../core/companyScope.js', () => ({ myEffectiveCompanyId: () => 'me', companyScopeFilters: () => [] }))
const { buildAfterSalesFollowups, scheduleAfterSales, undoDelivery, undoDeliveryPatch, isUndoDelivery } = await import('./afterSales.js')
beforeEach(() => { calls.length = 0 })

describe('after-sales follow-ups', () => {
  const b = { id: 'B1', customerId: 'C1', custName: 'ก', brand: 'BYD', model: 'Seal', salesName: 'วิชัย', actualDeliveryDate: '2026-10-20', companyId: 'c1' }
  it('plans 7/30/180 days after delivery', () => {
    const f = buildAfterSalesFollowups(b, '2026-10-25')
    expect(f.map(x => x.dueDate)).toEqual(['2026-10-27', '2026-11-19', '2027-04-18'])
    expect(f[0]).toMatchObject({ sourceBookingId: 'B1', customerId: 'C1', salesperson: 'วิชัย', vehicleModel: 'BYD Seal', status: 'pending' })
  })
  it('uses today when no delivery date and skips old or already scheduled deliveries', () => {
    expect(buildAfterSalesFollowups({ id: 'B2' }, '2026-10-25')[0].dueDate).toBe('2026-11-01')
    expect(buildAfterSalesFollowups({ ...b, actualDeliveryDate: '2026-09-01' }, '2026-10-25')).toEqual([])
    expect(buildAfterSalesFollowups({ ...b, afterSalesScheduled: true }, '2026-10-25')).toEqual([])
    expect(buildAfterSalesFollowups(null)).toEqual([])
  })
  it('creates them once and marks the booking', async () => {
    const bk = { id: 'B3', companyId: 'c1' }
    expect(await scheduleAfterSales(bk)).toBe(3)
    expect(calls.filter(c => c[0] === 'create')[0][2].companyId).toBe('c1')
    expect(calls.at(-1)).toEqual(['update', 'bookings', 'B3', { afterSalesScheduled: true }])
    expect(await scheduleAfterSales(bk)).toBe(0)
  })
  it('also adds the first service reminder (180 days) once (v1.0.1272)', async () => {
    // ตรึงวันที่ — ส่งมอบเกิน 14 วันจะไม่สร้างนัดย้อนหลัง (test เดิมพังเองหลัง 04/12/2026)
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-11-22T03:00:00Z'))
    const bk = { ...b, id: 'B4', actualDeliveryDate: '2026-11-20', phone: '0812345678', whitePlate: '1กก 99' }
    await scheduleAfterSales(bk)
    const rem = calls.filter(c => c[0] === 'create' && c[1] === 'service_reminders')
    expect(rem.length).toBe(1)
    expect(rem[0][2]).toMatchObject({ customer: 'ก', phone: '0812345678', plate: '1กก 99', model: 'BYD Seal', dueDate: '2027-05-19', booked: false, customerId: 'C1', fromBookingId: 'B4' })
    calls.length = 0
    await scheduleAfterSales(bk)
    expect(calls.length).toBe(0)
    vi.useRealTimers()
  })
})

describe('undo a mistaken delivery (v1.0.2762)', () => {
  it('clears only a recent delivery date', () => {
    expect(undoDeliveryPatch({ actualDeliveryDate: '2026-12-22', afterSalesScheduled: true }, '2026-12-22')).toEqual({ actualDeliveryDate: '', afterSalesScheduled: false })
    expect(undoDeliveryPatch({ actualDeliveryDate: '2026-10-01' }, '2026-12-22')).toEqual({})
    expect([isUndoDelivery('ส่งมอบแล้ว', 'ยอดจองคงค้าง'), isUndoDelivery('ส่งมอบแล้ว', 'ส่งมอบแล้ว'), isUndoDelivery('รอรถ', 'ถอนจอง')]).toEqual([true, false, false])
  })
  it('removes this booking\'s pending after-sales calls only, frees the car, keeps finished calls', async () => {
    rows = {
      followups: [{ id: 'f1', sourceBookingId: 'B1', afterSales: true, status: 'pending' }, { id: 'f2', sourceBookingId: 'B1', afterSales: true, status: 'done' }, { id: 'f3', sourceBookingId: 'B9', afterSales: true, status: 'pending' }, { id: 'f4', sourceBookingId: 'B1', status: 'pending' }],
      service_reminders: [{ id: 's1', fromBookingId: 'B1' }, { id: 's2', fromBookingId: 'B1', contacted: true }],
      vehicles: [{ id: 'v1', vin: 'V1', status: 'sold' }, { id: 'v2', vin: 'V2', status: 'sold' }],
    }
    expect(await undoDelivery({ id: 'B1', vin: 'V1', customerId: 'C1' }, 'ยอดจองคงค้าง')).toBe(1)
    expect(calls.filter(c => c[0] === 'delete').map(c => c[2])).toEqual(['f1', 's1'])
    expect(calls.filter(c => c[0] === 'update').map(c => [c[1], c[2], c[3].status || c[3].stage])).toEqual([['vehicles', 'v1', 'reserved'], ['customers', 'C1', 'booking']])
    calls.length = 0; await undoDelivery({ id: 'B1', vin: 'V1', customerId: 'C1' }, 'ถอนจอง')
    expect(calls.filter(c => c[0] === 'update')).toEqual([['update', 'vehicles', 'v1', { status: 'available' }]])
  })
})
