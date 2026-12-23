import { describe, it, expect, vi, beforeEach } from 'vitest'
const upd = vi.fn(async () => {}); let cust = null
vi.mock('../core/db.js', () => ({ listAllDocs: vi.fn(async () => []), readDoc: vi.fn(async () => cust), updateDocData: (...a) => upd(...a) }))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
import { markCustomerBooked, maybeMarkCustomerDelivered, openBookingOf } from './bookingSync.js'
import { quickBookingFields } from './quoteToBooking.js'
beforeEach(() => upd.mockClear())

describe('customer who was lost comes back and books (v1.0.2772)', () => {
  it('clears the lost flag and keeps the old reason', async () => {
    cust = { id: 'c1', isLost: true, lostReason: 'ราคา' }
    expect(await markCustomerBooked('c1', 'b1')).toMatchObject({ stage: 'booking', bookingId: 'b1', isLost: false, prevLostReason: 'ราคา' })
    await maybeMarkCustomerDelivered({ customerId: 'c1' })
    expect(upd.mock.calls.at(-1)[2]).toMatchObject({ stage: 'delivered', isLost: false })
  })
  it('normal customer: no lost fields written', async () => {
    cust = { id: 'c1' }
    expect(Object.keys(await markCustomerBooked('c1', 'b1')).sort()).toEqual(['bookingId', 'stage', 'stageChangedAt'])
    expect(await markCustomerBooked('', 'b1')).toBe(null)
  })
})
describe('openBookingOf', () => {
  const l = [{ id: 'a', customerId: 'c1', status: 'ถอนจอง' }, { id: 'b', customerId: 'c1', status: 'ส่งมอบแล้ว' }, { id: 'c', phone: '081-234-5678', status: 'รอส่งมอบ' }]
  it('open ones only, by customer or phone', () => {
    expect(openBookingOf({ customerId: 'c1' }, l)).toBe(null)
    expect(openBookingOf({ phone: '0812345678' }, l).id).toBe('c')
    expect(openBookingOf({ phone: '0812345678' }, l, 'c')).toBe(null)
    expect(openBookingOf({ phone: '' }, [{ id: 'x', phone: '', status: 'จอง' }, null])).toBe(null)
  })
})
describe('quickBookingFields', () => {
  it('same sums as the wizard', () => {
    const r = quickBookingFields({ model: 'S07', price: 1000000, discount: 50000, accessories: 10000, down: 160000, installments: 60, interestRate: 3, quotationId: 'q1', sale: {} }, 0)
    expect(r).toMatchObject({ price: 1000000, financeAmount: 800000, monthly: Math.round(800000 * 1.15 / 60), quotationId: 'q1' })
  })
})
