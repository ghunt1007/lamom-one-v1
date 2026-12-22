import { describe, it, expect } from 'vitest'
import { finResultPlan, finResultDone, finResultFollowup } from './docReader.js'
import { finBookingPlan } from './finBooking.js'
import { bookingNextStep, bookingNextAction } from './bookingNext.js'
import { finRecheck } from './bookingMoney.js'

const C = { id: 'c', firstName: 'วิภา', phone: '0811111111', assignedTo: 'กมล' }
const APP = { id: 'a', customerId: 'c', custName: 'วิภา', bank: 'KBANK', status: 'pending', loanAmount: 800000, downPayment: 200000, tenure: 60, rate: 2.4, monthlyPayment: 14933, bookingId: 'b' }
const fin = o => ({ result: 'approved', bank: 'KBANK', loanAmount: 0, down: 0, months: 0, rate: 0, monthly: 0, ...o })
const plan = o => finResultPlan(fin(o), C, [APP], { today: '2026-12-23' })
describe('finance approves less than requested (v1.0.2835)', () => {
  it('raises the down payment and recomputes the instalment', () => {
    const p = plan({ loanAmount: 700000 })
    expect(p.data).toMatchObject({ status: 'approved', loanAmount: 700000, approvedLoan: 700000, askedLoan: 800000, downPayment: 300000, monthlyPayment: Math.round(700000 * 1.12 / 60) })
    expect(p.before).toMatchObject({ approvedLoan: null, askedLoan: null, downPayment: 200000 })
    const d = finResultDone(p, C)
    expect(d.line).toContain('ลูกค้าต้องดาวน์เพิ่ม')
    expect(d.copy).toContain('เงินดาวน์ที่ต้องเตรียม')
    expect(finResultFollowup(p, C, { today: '2026-12-23' }).note).toContain('คุยเรื่องดาวน์ก่อน')
  })
  it('what the letter says wins; a full approval stays as before', () => {
    expect(plan({ loanAmount: 700000, down: 310000, monthly: 13500 }).data).toMatchObject({ downPayment: 310000, monthlyPayment: 13500 })
    const full = plan({ loanAmount: 800000 })
    expect(full.data.askedLoan).toBeUndefined()
    expect(finResultDone(full, C).line).not.toContain('⚠️')
    expect(finResultDone(full, C).copy).not.toContain('เงินดาวน์ที่ต้องเตรียม')
    expect(plan({}).data.approvedLoan).toBeUndefined()
  })
  it('the booking asks to fix the down payment, and clears once it is fixed', () => {
    const b = { id: 'b', customerId: 'c', status: 'รอผลไฟแนนซ์', finStatus: 'รอผล', financeCo: 'KBANK', price: 1000000, down: 200000, financeAmount: 800000 }
    const p = finBookingPlan('approved', { ...APP, ...plan({ loanAmount: 700000 }).data }, { bookings: [b], today: '2026-12-23' })
    expect(p.patch).toMatchObject({ finStatus: 'ผ่าน' })
    expect(p.patch.finRecheck).toContain('฿700,000')
    const nb = { ...b, ...p.patch }
    expect(bookingNextStep(nb, '2026-12-23').text).toBe(p.patch.finRecheck)
    expect(bookingNextAction(nb, '2026-12-23').key).toBe('edit')
    expect(finRecheck(nb, { down: 300000, financeAmount: 700000 })).toBe('')
    expect(finBookingPlan('approved', APP, { bookings: [b], today: '2026-12-23' }).patch.finRecheck).toBeUndefined()
  })
})
