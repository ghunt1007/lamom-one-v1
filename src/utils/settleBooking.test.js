import { describe, it, expect, vi, beforeEach } from 'vitest'
const h = vi.hoisted(() => ({ upd: [], rows: {} }))
vi.mock('../core/db.js', () => ({ createDoc: async () => 'x', updateDocData: async (c, id, p) => { h.upd.push([c, id, p]) }, listDocs: async (c, f) => (h.rows[c] || []).filter(r => f.every(([k, op, v]) => op === '==' ? r[k] === v : op === '>=' ? String(r[k]) >= v : true)) }))
vi.mock('../core/companyScope.js', () => ({ myEffectiveCompanyId: () => 'co', companyScopeFilters: () => [] }))
import { quotesForBooking, settleAfterBooking } from './leadFollowups.js'
import { addDaysTo } from './leadFollowupPlan.js'
import { todayBangkok } from './format.js'
const today = todayBangkok()
const q = (id, x = {}) => ({ id, customerId: 'c1', phone: '0800000001', brand: 'DEEPAL', model: 'S07', status: 'sent', createdDate: addDaysTo(today, -5), ...x })
const b = { id: 'b1', bookingNo: 'SK1', customerId: 'c1', phone: '0800000001', model: 'DEEPAL S07', bookingDate: today, status: 'รอรถ' }
beforeEach(() => { h.upd = []; h.rows = {} })
describe('ใบจองใหม่ → ปิดงานตามใบเสนอ', () => {
  it('ผูกใบรุ่นเดียวกัน เลือกใบที่ตกลงแล้วก่อน', () => {
    const r = quotesForBooking(b, [q('a'), q('ok', { status: 'accepted', createdDate: addDaysTo(today, -20) }), q('other', { model: 'L07' }), q('done', { bookingId: 'z' }), q('rej', { status: 'rejected' }), q('someone', { customerId: 'c2', phone: '0899999999' })])
    expect(r.link.id).toBe('ok')
    expect(r.open.map(x => x.id)).toEqual(['a', 'ok', 'other'])
    expect(quotesForBooking({ ...b, model: 'S07 Max' }, [q('v', { variant: 'Max' })]).link.id).toBe('v')
    expect(quotesForBooking({ ...b, model: 'E07' }, [q('a')]).link).toBe(null)
  })
  it('อัปเดตใบเสนอ ใบจอง และปิดนัด', async () => {
    h.rows = { quotations: [q('a')], followups: [{ id: 'f1', autoLead: true, status: 'pending', customerId: 'c1', dueDate: today }, { id: 'f2', status: 'pending', sourceQuotationId: 'a', dueDate: today }] }
    expect((await settleAfterBooking(b)).id).toBe('a')
    expect(h.upd.find(x => x[0] === 'quotations')[2]).toMatchObject({ status: 'accepted', bookingId: 'b1' })
    expect(h.upd.find(x => x[0] === 'bookings')[2]).toEqual({ quotationId: 'a', __fromSheet: true })
    expect(h.upd.filter(x => x[0] === 'followups').map(x => x[1]).sort()).toEqual(['f1', 'f2'])
  })
  it('ใบเก่าที่นำเข้าย้อนหลัง/ถอนจอง ไม่ทำอะไร', async () => {
    h.rows = { quotations: [q('a')] }
    await settleAfterBooking({ ...b, bookingDate: '2025-01-01' }); await settleAfterBooking({ ...b, status: 'ถอนจอง' })
    expect(h.upd).toEqual([])
  })
})
