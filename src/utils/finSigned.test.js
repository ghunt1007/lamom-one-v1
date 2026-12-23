import { describe, it, expect } from 'vitest'
import { parseDocReply, finResultLine, finResultPlan, finResultDone, finResultFollowup, finPlanFromBooking } from './docReader.js'
import { finBookingPlan } from './finBooking.js'
import { bookingNextStep, bookingNextAction } from './bookingNext.js'

const T = '2026-12-23', c = { id: 'c1', firstName: 'วิภา', lastName: 'ใจดี', phone: '0811111111' }
const read = f => parseDocReply(JSON.stringify({ category: 'finance_result', title: 'x', summary: 's', finance: f, customer: { name: 'วิภา ใจดี' } })).finance
const app = { id: 'a1', customerId: 'c1', bank: 'กสิกร', status: 'approved', approvedDate: '2026-12-18', bookingId: 'b1' }
const bk = { id: 'b1', customerId: 'c1', status: 'ยอดจองคงค้าง', finStatus: 'รอเซ็นสัญญา', financeCo: 'กสิกร', approveDate: '2026-12-18', bookingDate: '2026-12-10' }

describe('v1.0.2864 สัญญาเช่าซื้อเซ็นแล้ว / PO จากไฟแนนซ์', () => {
  it('อ่านขั้นจากเอกสาร', () => {
    expect(read({ result: 'approved', bank: 'กสิกร', stage: 'signed', signDate: '22/12/2569' })).toMatchObject({ result: 'approved', stage: 'signed', signDate: '2026-12-22' })
    expect(read({ result: '', bank: 'กสิกร', stage: 'PO' })).toMatchObject({ result: 'approved', stage: 'po' })
    expect(read({ result: 'approved', stage: 'ยังไม่เซ็น' }).stage).toBeUndefined()
    expect(read({ result: 'rejected', stage: 'po' }).stage).toBeUndefined()
  })
  it('ใบจองได้วันเซ็น + ไม่ส่งข่าวดีซ้ำ', () => {
    const p = finResultPlan(read({ result: 'approved', bank: 'กสิกร', stage: 'signed', signDate: '2026-12-22' }), c, [app], { today: T })
    expect(p.data).toMatchObject({ signedDate: '2026-12-22' }); expect(p.data.approvedDate).toBeUndefined()
    const d = finResultDone(p, c)
    expect(d.line).toContain('เซ็นสัญญาแล้ว'); expect(d.copy).toContain('นัดวันรับรถ'); expect(d.copy).not.toContain('ข่าวดี')
    expect(finResultFollowup(p, c, { today: T }).note).toContain('PO')
    expect(finBookingPlan('approved', { ...app, ...p.data }, { c, bookings: [bk], today: T }).patch).toMatchObject({ finStatus: 'ผ่าน', signDate: '2026-12-22' })
    expect(finBookingPlan('approved', { ...app, ...p.data }, { c, bookings: [{ ...bk, finStatus: 'ผ่าน', signDate: '2026-12-21' }], today: T })).toBeNull()
    expect(finBookingPlan('approved', { ...app, ...p.data }, { c, bookings: [{ ...bk, finStatus: 'ผ่าน', signDate: '2026-12-29' }], today: T }).patch.signDate).toBe('2026-12-22')
  })
  it('PO ไม่บอกวันเซ็น = ไม่เดาวัน แต่ผ่านแล้ว · ไม่มีใบยื่นก็ลงใบจองได้', () => {
    const f = read({ result: 'approved', bank: 'กสิกร', stage: 'po' })
    const p = finResultPlan(f, c, [app], { today: T })
    expect(p.data.signedDate).toBeUndefined(); expect(p.data.poDate).toBe(T)
    expect(finBookingPlan('approved', { ...app, ...p.data }, { c, bookings: [bk], today: T }).patch.signDate).toBeUndefined()
    expect(finPlanFromBooking(f, c, [bk], { today: T }).stage).toBe('po')
    expect(finResultLine(f)).toContain('PO')
  })
  it('ขั้นต่อไปของใบจองหลังเซ็น', () => {
    const b = { ...bk, finStatus: 'ผ่าน', signDate: '2026-12-22' }
    expect(bookingNextStep(b, T).text).toContain('เซ็นสัญญาไฟแนนซ์ กสิกร แล้ว'); expect(bookingNextAction(b, T).key).toBe('edit')
    expect(bookingNextStep({ ...b, signDate: '2026-12-29' }, T).text).toContain('นัดเซ็นสัญญา')
  })
})
