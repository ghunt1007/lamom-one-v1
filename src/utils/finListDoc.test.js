import { describe, it, expect } from 'vitest'
import { parseDocReply, defaultSavePlan } from './docReader.js'
import { finListPlan, finListLines, finListBySeller, finListCopies } from './finListDoc.js'

const res = parseDocReply(JSON.stringify({ category: 'finance_list', title: 'สรุปผล', summary: 's', keyPoints: ['k'], cars: [
  { custName: 'คุณสมชาย ใจดี', result: 'อนุมัติ', bank: 'กสิกร', loanAmount: '600,000', monthly: 9900 },
  { custName: 'วิภา สุขใจ', phone: '082-222-2222', result: 'ไม่ผ่าน', bank: 'ttb', reason: 'ภาระสูง' },
  { custName: 'มานะ ไม่มีแอป', result: 'ผ่าน', bank: 'SCB' },
  { custName: 'คนแปลกหน้า', result: 'approved' },
  { custName: 'รอ ก่อน', result: 'รอผล' },
  { result: 'approved' },
] }))
const customers = [{ id: 'c1', firstName: 'สมชาย', lastName: 'ใจดี', assignedTo: 'บี' }, { id: 'c2', firstName: 'วิภา', lastName: 'สุขใจ', phone: '0822222222', assignedTo: 'ซี' }, { id: 'c3', firstName: 'มานะ', lastName: 'ไม่มีแอป' }]
const apps = [{ id: 'a1', customerId: 'c1', custName: 'สมชาย ใจดี', bank: 'กสิกร', status: 'submitted', submittedDate: '2026-12-20' }]
const bookings = [{ id: 'b2', customerId: 'c2', custName: 'วิภา สุขใจ', phone: '0822222222', status: 'ยอดจองคงค้าง', finStatus: 'รอผล', financeCo: 'ttb', bookingDate: '2026-12-18' }]

describe('finListDoc', () => {
  it('reads rows, never keeps names in knowledge', () => {
    expect(res.cars.map(x => x.result)).toEqual(['approved', 'rejected', 'approved', 'approved', 'pending'])
    expect(res.cars[0].loanAmount).toBe(600000); expect(res.cars[1].phone).toBe('0822222222')
    expect(defaultSavePlan(res)).toMatchObject({ finlist: true, knowledge: false })
  })
  it('application first, booking when there is none; the rest is explained', () => {
    const fl = finListPlan(res.cars, { customers, apps, bookings, today: '2026-12-24' })
    expect(fl.rows.map(x => x.state)).toEqual(['ok', 'ok', 'noapp', 'nocust', 'wait'])
    expect(fl.rows.map(x => x.from || '')).toEqual(['app', 'booking', '', '', ''])
    const t = finListLines(fl).join('\n')
    expect(t).toContain('ผลไฟแนนซ์ 5 ราย'); expect(t).toContain('หาลูกค้าไม่เจอ'); expect(t).not.toMatch(/undefined|NaN/)
    const done = fl.rows.filter(x => x.state === 'ok')
    expect(finListBySeller(done)).toEqual({ บี: ['สมชาย ใจดี ✅ อนุมัติ (กสิกร)'], ซี: ['วิภา สุขใจ ❌ ไม่ผ่าน (ttb)'] })
    expect(finListCopies(done).length).toBe(2)
  })
  it('second send of the same list writes nothing again', () => {
    const fl = finListPlan(res.cars.slice(0, 2), { customers, today: '2026-12-24', apps: [{ ...apps[0], status: 'approved', loanAmount: 600000, monthlyPayment: 9900 }], bookings: [{ ...bookings[0], finStatus: 'ไม่ผ่าน' }] })
    expect(fl.rows.map(x => x.state)).toEqual(['same', 'same'])
  })
})
