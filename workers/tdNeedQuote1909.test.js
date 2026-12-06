import { describe, it, expect } from 'vitest'
import { buildMorningSections, focusLines } from './daily-report.js'
import { tdNeedQuote } from '../src/utils/quoteQuestions.js'
const today = '2026-12-06'
const base = { bookings: [], customers: [], followups: [], quotes: [] }
const tds = [
  { id: 't1', customerName: 'วิภา ทดสอบ', model: 'S07', date: '2026-12-05', status: 'done', result: 'interested', staff: 'สมชาย', phone: '081-111-1111' },
  { id: 't2', customerName: 'มานี', model: 'S05', date: '2026-12-03', status: 'done', result: 'maybe', staff: 'สมชาย' },
  { id: 't3', customerName: 'ปิติ', model: 'L07', date: '2026-12-04', status: 'done', result: 'notinterested', staff: 'สมชาย' },
  { id: 't4', customerName: 'ชูใจ', model: 'S07', date: '2026-11-10', status: 'done', result: 'interested', staff: 'สมชาย' },
  { id: 't5', customerName: 'จองแล้ว', customerId: 'cb', model: 'S07', date: '2026-12-04', status: 'done', result: 'interested', staff: 'สมชาย' },
]
describe('tdNeedQuote (v1.0.1909)', () => {
  it('interested/maybe in 10 days with no quote', () => {
    const r = tdNeedQuote(tds, [{ customerName: 'มานี ใจดี', createdDate: '2026-12-04', status: 'sent' }], today, { customers: [{ id: 'cb', stage: 'booking' }] })
    expect(r.map(x => x.name)).toEqual(['วิภา ทดสอบ'])
    expect(r[0]).toMatchObject({ ago: 1, result: 'interested', staff: 'สมชาย' })
  })
  it('quote matched by phone counts', () => {
    expect(tdNeedQuote(tds.slice(0, 1), [{ customerName: 'อื่น', phone: '0811111111', createdDate: '2026-12-05' }], today)).toEqual([])
  })
  it('shows in the seller 09:00 message + focus', () => {
    const [sec] = buildMorningSections({ ...base, testDrives: tds.slice(0, 1) }, { today })
    expect(sec.text).toContain('🧾 ทดลองขับแล้วสนใจ ยังไม่ได้ออกใบเสนอราคา: 1 ราย · พิมพ์: ออกใบเสนอ <ชื่อ> <รุ่น>')
    expect(sec.text).toContain('วิภา ทดสอบ (S07) · ขับเมื่อ เมื่อวาน · สนใจมาก')
    expect(sec.focus.join('\n')).toContain('ออกใบเสนอราคาให้ วิภา ทดสอบ (S07)')
  })
})

import { withoutBooked, quoteFollowItems } from '../src/utils/quoteQuestions.js'
describe('quotes of customers who already booked (Sheet) are dropped (v1.0.1910)', () => {
  const quotes = [
    { id: 'a', status: 'accepted', customerId: 'c1', customerName: 'เอ', createdDate: '2026-12-01', salesperson: 'สมชาย' },
    { id: 'b', status: 'sent', phone: '081-222-2222', customerName: 'บี', createdDate: '2026-11-20', sentDate: '2026-11-20', validUntil: '2026-12-20', salesperson: 'สมชาย' },
    { id: 'c', status: 'accepted', customerId: 'c3', customerName: 'ซี', createdDate: '2026-12-01', salesperson: 'สมชาย' },
  ]
  const bookings = [
    { customerId: 'c1', bookingDate: '2026-12-03', status: 'รอรถ' },
    { phone: '0812222222', bookingDate: '2026-12-02', status: 'รอผลไฟแนนซ์' },
    { customerId: 'c3', bookingDate: '2025-05-01', status: 'ส่งมอบแล้ว' },
  ]
  it('drops by customerId / phone, keeps repeat buyer with an old booking', () => {
    expect(withoutBooked(quotes, { bookings }).map(q => q.id)).toEqual(['c'])
    expect(withoutBooked(quotes, { bookings: [{ customerId: 'c1', bookingDate: '2026-12-03', status: 'ถอนจอง' }] }).map(q => q.id)).toEqual(['a', 'b', 'c'])
    expect(withoutBooked(quotes, { bookings: [], customers: [{ id: 'c3', stage: 'booking' }] }).map(q => q.id)).toEqual(['a', 'b'])
  })
  it('quoteFollowItems uses it when bookings given', () => {
    expect(quoteFollowItems(quotes, '2026-12-06', { bookings }).map(q => q.id)).toEqual(['c'])
    expect(quoteFollowItems(quotes, '2026-12-06').map(q => q.id).sort()).toEqual(['a', 'b', 'c'])
  })
  it('09:00 message skips booked', () => {
    expect(buildMorningSections({ bookings, customers: [], followups: [], testDrives: [], quotes: quotes.slice(0, 2) }, { today: '2026-12-06' }).map(s => s.text).join('\n')).not.toContain('ใบเสนอราคาต้องตาม')
  })
  it('tdNeedQuote skips customers who booked after the drive', () => {
    expect(tdNeedQuote([{ customerName: 'ดี', phone: '0899999999', date: '2026-12-04', result: 'interested', staff: 'x' }], [], '2026-12-06', { bookings: [{ phone: '089-999-9999', bookingDate: '2026-12-05', status: 'รอรถ' }] })).toEqual([])
  })
})

import { markBooked, quoteStats } from '../src/utils/quoteQuestions.js'
describe('markBooked keeps totals (v1.0.1911)', () => {
  it('booked customer quote is closed, not removed', () => {
    const qs = [{ id: 'a', status: 'sent', customerId: 'c1', createdDate: '2026-12-01', sentDate: '2026-12-01', validUntil: '2026-12-30' }, { id: 'r', status: 'rejected', customerId: 'c1', createdDate: '2026-12-01' }]
    const m = markBooked(qs, { bookings: [{ customerId: 'c1', bookingDate: '2026-12-02', status: 'รอรถ' }] })
    expect(m.map(q => q.status)).toEqual(['accepted', 'rejected'])
    const st = quoteStats({ quotes: m, today: '2026-12-06' })
    expect(st.total).toBe(2)
    expect(st.waiting.length + st.toBook.length).toBe(0)
  })
})

import { buildMyDay } from '../src/utils/myDay.js'
describe('quote call-back follow-up skipped once the customer booked (v1.0.1917)', () => {
  const customers = [{ id: 'c1', firstName: 'จอง', stage: 'booking' }, { id: 'c2', firstName: 'ยัง', stage: 'pp' }]
  const followups = [
    { id: 'f1', customerId: 'c1', customerName: 'จอง', sourceQuotationId: 'q1', status: 'pending', dueDate: '2026-12-05', salesperson: 'สมชาย' },
    { id: 'f2', customerId: 'c2', customerName: 'ยัง', sourceQuotationId: 'q2', status: 'pending', dueDate: '2026-12-05', salesperson: 'สมชาย' },
    { id: 'f3', customerId: 'c1', customerName: 'จอง', status: 'pending', dueDate: '2026-12-05', salesperson: 'สมชาย' },
  ]
  it('MyDay', () => {
    expect(buildMyDay({ customers, followups }, { today: '2026-12-06' }).followups.map(f => f.id)).toEqual(['f2', 'f3'])
  })
  it('09:00', () => {
    const txt = buildMorningSections({ bookings: [], customers, followups, testDrives: [], quotes: [] }, { today: '2026-12-06' }).map(s => s.text).join('\n')
    expect(txt).toContain('📞 Follow-up วันนี้/เลยกำหนด: 2')
  })
})

import { approvedNoQuote } from '../src/utils/quoteLineCmd.js'
describe('approved discount without quote (v1.0.1922)', () => {
  const negs = [
    { customer: 'คุณวิภา ทดสอบ', model: 'S07', discount: 30000, status: 'approved', sales: 'สมชาย', date: '2026-12-04' },
    { customer: 'มานี', model: 'S05', discount: 20000, status: 'approved', sales: 'สมชาย', date: '2026-12-03' },
    { customer: 'ปิติ', model: 'S05', discount: 20000, status: 'pending', sales: 'สมชาย', date: '2026-12-03' },
    { customer: 'ชูใจ', model: 'S05', discount: 20000, status: 'approved', sales: 'สมชาย', date: '2026-11-01' },
  ]
  const quotes = [{ customerName: 'มานี ใจดี', createdDate: '2026-12-04' }]
  it('lists approved (7 days) with no quote since approval', () => {
    expect(approvedNoQuote(negs, quotes, '2026-12-06')).toEqual([{ name: 'วิภา ทดสอบ', model: 'S07', discount: 30000, date: '2026-12-04', sales: 'สมชาย' }])
  })
  it('09:00 line + focus', () => {
    const [sec] = buildMorningSections({ bookings: [], customers: [], followups: [], testDrives: [], quotes, discNegs: negs }, { today: '2026-12-06' })
    expect(sec.text).toContain('💰 ส่วนลดอนุมัติแล้ว ยังไม่ออกใบเสนอราคา: 1 ราย')
    expect(sec.text).toContain('วิภา ทดสอบ (S07) · ลด ฿30,000')
    expect(sec.focus.join('\n')).toContain('ออกใบเสนอราคาให้ วิภา ทดสอบ พร้อมส่วนลดที่อนุมัติแล้ว ฿30,000')
  })
})
