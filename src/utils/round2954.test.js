import { describe, it, expect, vi } from 'vitest'
vi.mock('../core/db.js', () => ({ createDoc: vi.fn(), updateDocData: vi.fn(), listDocs: vi.fn(async () => []), softDelete: vi.fn() }))
vi.mock('../core/companyScope.js', () => ({ myEffectiveCompanyId: () => null, companyScopeFilters: () => [] }))
import { linkPlan, linkMore, linkNeeds } from './docLinks.js'
import { parseDocReply, catFromWords, defaultSavePlan, leadRowsFromDoc, finResultPlan, finResultLine, finResultDone } from './docReader.js'
import { finBookingPlan } from './finBooking.js'
import { bookingFinanceLine } from './financeQueue.js'
import { custAsk, custAskLine } from './custAsk.js'
import { buildAfterSalesFollowups } from './afterSales.js'
import { walkinAnswer } from './opsQuestions.js'

const T = '2026-12-24'
const ctx = { today: T, now: T + 'T03:00:00.000Z', by: 'วิภา', byUid: 'u', staff: [{ id: 's', firstName: 'วิภา', lastName: 'ดี' }], bookings: [], customers: [], existing: {} }
describe('v1.0.2954 สมุดเยี่ยมชมโชว์รูม', () => {
  const r = parseDocReply(JSON.stringify({ category: 'visit_log', title: 'สมุด', summary: 's', keyPoints: ['k'], link: [
    { name: 'มานพ ทดสอบ', phone: '081 999 0001', date: '24/12/2569', time: '10.30', model: 'S07', interest: 'hot', staff: 'วิภา', outcome: 'test_drive' },
    { name: 'ไม่ให้เบอร์' }, { name: 'พิมพ์ผิดปี', date: '2027-12-24' }] }))
  it('ลงหน้า Walk-in ตามวันจริง + คนมีเบอร์เป็นลีด', () => {
    expect(linkNeeds(r)).toMatchObject({ staff: true, customers: true })
    const p = linkPlan(r, { ...ctx, customers: [{ id: 'c1', firstName: 'มานพ', phone: '0819990001' }] })
    expect(p.items).toHaveLength(2)
    expect(p.blocked).toHaveLength(1)
    expect(p.items[0]).toMatchObject({ col: 'walk_ins', data: { name: 'มานพ ทดสอบ', interestedIn: 'S07', interest: 'hot', outcome: 'test_drive', visitTime: '2026-12-24T03:30:00.000Z', customerId: 'c1' } })
    expect(p.items[0].data.staff).toContain('วิภา')
    expect(walkinAnswer(p.items.map(i => i.data), { today: T }).n).toBe(2)
    expect(defaultSavePlan(r).leads).toBe(true)
    expect(leadRowsFromDoc(r, 'walk-in')).toHaveLength(1)
    expect(linkMore(r, ctx).join()).toMatch(/2 คนไม่มีเบอร์/)
    expect(linkPlan(r, { ...ctx, existing: { walk_ins: p.items.map((i, n) => ({ id: 'w' + n, ...i.data })) } }).items).toEqual([])
  })
  it('คำที่พิมพ์', () => { expect(catFromWords('สมุดเยี่ยมชม')).toBe('visit_log'); expect(catFromWords('รายชื่อลูกค้าจากบูธ')).toBe('lead_list') })
})
describe('v1.0.2954 สัญญาเช่าซื้อ: เลขที่สัญญา + งวดแรก', () => {
  const c = { id: 'c1', firstName: 'วิภา', phone: '0811111111' }
  const r = parseDocReply(JSON.stringify({ category: 'finance_result', title: 'สัญญา', summary: 's', keyPoints: ['k'], finance: { result: 'approved', bank: 'กรุงศรี', monthly: 9500, months: 84, stage: 'signed', signDate: '2026-12-20', contractNo: 'HP-1234', firstDue: '25/01/2570' } }))
  const app = { id: 'a1', customerId: 'c1', bank: 'กรุงศรี', status: 'approved', approvedDate: '2026-12-10', bookingId: 'b1' }
  const bk = { id: 'b1', customerId: 'c1', custName: 'วิภา ดี', phone: '0811111111', status: 'จอง', finStatus: 'ผ่าน', approveDate: '2026-12-10', financeCo: 'กรุงศรี', salesName: 'เอ' }
  it('ลงใบยื่น → ใบจอง → ตอบคำถาม → เตือนก่อนงวดแรก', () => {
    expect(finResultLine(r.finance)).toMatch(/สัญญา HP-1234.*งวดแรก 25\/01/)
    const p = finResultPlan(r.finance, c, [app], { today: T })
    expect(p.data).toMatchObject({ contractNo: 'HP-1234', firstDueDate: '2027-01-25', signedDate: '2026-12-20' })
    expect(finResultDone(p, c).copy).toMatch(/งวดแรก 25\/01/)
    const b = finBookingPlan('approved', { ...app, ...p.data }, { c, bookings: [bk], today: T })
    expect(b.patch).toMatchObject({ contractNo: 'HP-1234', firstDueDate: '2027-01-25', monthly: 9500 })
    const now = { ...bk, ...b.patch }
    expect(bookingFinanceLine(now)).toMatch(/สัญญา HP-1234 · งวดแรก/)
    expect(custAskLine('firstdue', { c, b: now, today: T })).toMatch(/^📅 งวดแรก 25\/01/)
    expect(custAskLine('contract', { c, b: now, today: T })).toMatch(/^🧾 เลขที่สัญญา HP-1234/)
    expect(custAskLine('contract', { c, b: bk, today: T })).toMatch(/ยังไม่มีเลขที่สัญญา/)
    const f = buildAfterSalesFollowups({ ...now, actualDeliveryDate: T }, T)
    expect(f).toHaveLength(4)
    expect(f[3]).toMatchObject({ dueDate: '2027-01-22', type: 'line', purpose: 'เตือนงวดแรก' })
    expect(buildAfterSalesFollowups({ ...now, firstDueDate: '2026-12-25', actualDeliveryDate: T }, T)).toHaveLength(3)
  })
  it('ถามเป็นภาษาพูด', () => {
    for (const q of ['วิภาเริ่มผ่อนวันไหน', 'งวดแรกของวิภาวันไหน', 'วิภาจ่ายงวดแรกเมื่อไหร่', 'วิภาเริ่มผ่อนเมื่อไร']) expect([q, custAsk(q)]).toEqual([q, { who: 'วิภา', topic: 'firstdue' }])
    for (const q of ['เลขที่สัญญาของวิภา', 'เลขสัญญาวิภาอะไร', 'วิภาเลขที่สัญญาอะไร']) expect([q, custAsk(q)]).toEqual([q, { who: 'วิภา', topic: 'contract' }])
  })
})
