import { describe, it, expect } from 'vitest'
import {
  parsePortalPayload, mapPortalBooking, planPortalSync, newBookingFromPortal, portalFormText, portalDate,
  deepalPortalFacts, bookmarkletHref, BOOKMARKLET_SOURCE, PAYLOAD_PREFIX, isKeyedStatus,
} from './deepalPortal.js'

const row = (o = {}) => ({
  id: 'p1', no: 'SKA0000010', date: '2026-11-29T17:00:00.000Z', status: 'submitted', price: 899000, deposit: 4000, down: 269700,
  delivery: '2026-12-31T00:00:00.000Z', payType: 'financing', months: 84, rate: 1.99, monthly: 9000,
  cust: { name: 'สมชาย  ทดสอบ', phone: '081-234-5678', address: 'กทม' }, car: { model: 'Deepal S05 BEV Max', vin: 'lvin1', colorOut: 'White' }, ...o,
})

describe('deepalPortal', () => {
  it('bookmarklet is valid JS and only reads the bookings list', () => {
    expect(() => new Function(BOOKMARKLET_SOURCE.replace(/\n/g, ''))).not.toThrow()
    expect(BOOKMARKLET_SOURCE).toContain("fetch('/api/bookings'")
    expect(BOOKMARKLET_SOURCE).not.toMatch(/tax_id|bank|password/i)
    expect(bookmarkletHref().startsWith('javascript:')).toBe(true)
  })

  it('parses the pasted payload and rejects other text', () => {
    const p = parsePortalPayload('xx ' + PAYLOAD_PREFIX + JSON.stringify({ at: 'a', rows: [row(), null] }))
    expect(p.rows).toHaveLength(1)
    expect(() => parsePortalPayload('hello')).toThrow()
  })

  it('maps a portal booking to LAMOM fields (Thai date, phone, financing)', () => {
    const m = mapPortalBooking(row())
    expect(m).toMatchObject({ bookingDate: '2026-11-30', deliveryDate: '2026-12-31', phone: '0812345678', custName: 'สมชาย ทดสอบ',
      vin: 'LVIN1', financeAmount: 629300, installments: 84, brand: 'DEEPAL', dealerPortalStatus: 'submitted' })
    expect(mapPortalBooking(row({ payType: 'cash' }))).toMatchObject({ finStatus: 'ซื้อสด', down: 0, installments: 0 })
    expect(portalDate('')).toBe('')
  })

  it('links by number/phone, fills only empty fields, reports conflicts, skips drafts', () => {
    const existing = [
      { id: 'b1', bookingNo: 'SKT1', phone: '0812345678', model: 'S05', status: 'รอรถ', price: 899000, deliveryDate: '2027-01-10' },
      { id: 'b2', bookingNo: 'SKA0000011', model: 'S07', status: 'รอรถ', price: 1 },
    ]
    const plan = planPortalSync([row(), row({ id: 'p2', no: 'SKA0000011', cust: {}, price: 2 }), row({ id: 'p3', no: 'SKA3', status: 'draft', cust: {} }), row({ id: 'p4', no: 'SKA4', cust: { phone: '0899999999' } })],
      existing, { syncedAt: 'now' })
    const u1 = plan.updates.find(u => u.id === 'b1')
    expect(u1.how).toBe('phone')
    expect(u1.patch).toMatchObject({ dealerPortalId: 'p1', dmsBooked: 'Y', bookingDeposit: 4000, vin: 'LVIN1', dealerPortalSyncedAt: 'now' })
    expect(u1.patch.price).toBeUndefined()
    expect(u1.patch.deliveryDate).toBeUndefined()
    expect(plan.conflicts.some(c => c.id === 'b1' && c.field === 'deliveryDate')).toBe(true)
    expect(plan.updates.find(u => u.id === 'b2').how).toBe('number')
    expect(plan.skippedDraft.map(m => m.dealerPortalNo)).toEqual(['SKA3'])
    expect(plan.creates.map(m => m.dealerPortalNo)).toEqual(['SKA4'])
  })

  it('does not touch bookings the user cannot edit, and warns on portal cancellation', () => {
    const ex = [{ id: 'b1', bookingNo: 'SKA0000010', status: 'รอรถ', dealerPortalId: 'p1', dealerPortalNo: 'SKA0000010', dealerPortalStatus: 'submitted', dmsBooked: 'Y' }]
    expect(planPortalSync([row()], ex, { canEdit: () => false }).notMine).toHaveLength(1)
    const p = planPortalSync([row({ status: 'cancelled' })], ex)
    expect(p.conflicts.some(c => c.field === 'dealerPortalStatus')).toBe(true)
    expect(isKeyedStatus('cancelled')).toBe(false)
  })

  it('builds a new booking and the copy text in portal form order', () => {
    const b = newBookingFromPortal(mapPortalBooking(row()), { companyId: 'c1', syncedAt: 'now' })
    expect(b).toMatchObject({ bookingNo: 'SKA0000010', status: 'ยอดจองคงค้าง', dmsBooked: 'Y', companyId: 'c1', importedFromDealerPortal: true })
    const t = portalFormText({ bookingNo: 'SK1', custName: 'ก ข', price: 1000000, down: 300000, bookingDate: '2026-11-30', deliveryDate: '2026-12-31', installments: 72 })
    expect(t.indexOf('CUSTOMER')).toBeLessThan(t.indexOf('VEHICLE'))
    expect(t).toContain('30% = 300,000')
    expect(t).toContain('วันที่จอง: 11/30/2026')
  })

  it('gives LAMI a summary without phone numbers', () => {
    const f = Object.values(deepalPortalFacts([
      { bookingNo: 'SK1', custName: 'มานี ใจดี', phone: '0812345678', model: 'S05', status: 'รอรถ' },
      { bookingNo: 'SK2', model: 'S07', status: 'รอรถ', dealerPortalId: 'p', dealerPortalStatus: 'approved', dealerPortalSyncedAt: '2026-11-30T01:00:00Z' },
    ]))[0]
    expect(f).toContain('ยังไม่ได้คีย์/ยังไม่ซิงก์กับเว็บดีลเลอร์ 1 ใบ')
    expect(f).toContain('อนุมัติแล้ว 1')
    expect(f).not.toContain('081')
  })
})

describe('deepalPortal: completed in portal (v1.0.1709)', () => {
  it('ticks dmsDelivered only when empty', () => {
    const ex = [{ id: 'b1', bookingNo: 'SKA0000010', status: 'รอส่งมอบ', dealerPortalId: 'p1', dmsBooked: 'Y' }]
    const u = planPortalSync([{ id: 'p1', no: 'SKA0000010', status: 'completed', cust: {}, car: {} }], ex).updates[0]
    expect(u.patch.dmsDelivered).toBe('Y')
    const ex2 = [{ ...ex[0], dmsDelivered: 'Y', dealerPortalStatus: 'completed', dealerPortalNo: 'SKA0000010' }]
    expect(planPortalSync([{ id: 'p1', no: 'SKA0000010', status: 'completed', cust: {}, car: {} }], ex2).updates).toHaveLength(0)
  })
})

import { planPortalCustomers, newCustomerFromPortal } from './deepalPortal.js'
describe('portal customers → LAMOM customers (v1.0.1716)', () => {
  it('creates new leads, links existing phones, skips booked/inactive and booking phones', () => {
    const p = planPortalCustomers([
      { id: 'c1', name: 'ใหม่  สนใจ', phone: '0811111111', status: 'new_lead', model: 'S07', interest: 'high' },
      { id: 'c2', name: 'มีแล้ว', phone: '081-222-2222', status: 'negotiating' },
      { id: 'c3', name: 'จองแล้ว', phone: '0833333333', status: 'booked' },
      { id: 'c4', name: 'ไม่มีเบอร์', phone: '', status: 'new_lead' },
      { id: 'c5', name: 'มากับใบจอง', phone: '0855555555', status: 'test_drive' },
    ], [{ id: 'x2', phone: '0812222222' }], { skipPhones: ['0855555555'] })
    expect(p.creates.map(m => m.dealerPortalCustomerId)).toEqual(['c1'])
    expect(p.creates[0]).toMatchObject({ name: 'ใหม่ สนใจ', stage: 'lead' })
    expect(p.links).toEqual([{ id: 'x2', patch: { dealerPortalCustomerId: 'c2' } }])
    const d = newCustomerFromPortal(p.creates[0], { companyId: 'co', assignedTo: 'เซลส์', today: '2026-12-01' })
    expect(d).toMatchObject({ firstName: 'ใหม่', lastName: 'สนใจ', stage: 'lead', interestedModel: 'S07', assignedTo: 'เซลส์', importedFromDealerPortal: true, temperature: 'hot' })
  })
  it('old v1 payloads still parse (no customers)', () => {
    expect(parsePortalPayload(PAYLOAD_PREFIX + JSON.stringify({ rows: [row()] })).customers).toEqual([])
  })
})
