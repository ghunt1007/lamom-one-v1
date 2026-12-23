import { describe, it, expect } from 'vitest'
import { reloanPatch, finRecheck, withFinRecheck } from './bookingMoney.js'
import { patchForCell } from './sheetColumns.js'
import { bookingNextStep, bookingNextAction } from './bookingNext.js'
import { finBookingPlan } from './finBooking.js'

const B = { id: 'b', bookingNo: '1', custName: 'ก', customerId: 'c', brand: 'DEEPAL', model: 'S07', variant: 'Pro', price: 1000000, down: 200000, financeAmount: 800000, installments: 60, interestRate: 2.4, monthly: 14933, finStatus: 'ผ่าน', financeCo: 'KTB', approveDate: '2026-12-01', status: 'รอรถ' }
describe('booking money after a price change (v1.0.2832)', () => {
  it('the instalment follows the new loan', () => {
    expect(reloanPatch(B, { price: 1100000 })).toEqual({ financeAmount: 900000, monthly: Math.round(900000 * 1.12 / 60) })
    expect(patchForCell(B, { f: 'down' }, 0.25)).toMatchObject({ down: 250000, financeAmount: 750000, monthly: 14000 })
  })
  it('0% stays 0%, an unknown rate is not guessed, cash has no instalment', () => {
    expect(reloanPatch({ ...B, interestRate: 0, monthly: 13333 }, { down: 400000 }).monthly).toBe(10000)
    expect(reloanPatch({ ...B, interestRate: 0, monthly: 0 }, { down: 400000 })).toEqual({ financeAmount: 600000 })
    expect(reloanPatch({ ...B, financeCo: 'ซื้อสด' }, { price: 1 }).monthly).toBeUndefined()
    expect(reloanPatch({}, {})).toEqual({ financeAmount: 0 })
  })
  it('keeps what the quote put inside the loan', () => {
    expect(reloanPatch({ ...B, financeAmount: 780000, sale: { loanShift: -20000 } }, { price: 1050000 }).financeAmount).toBe(830000)
    expect(reloanPatch({ ...B, sale: { loanShift: -20000 } }, { price: 1050000 }).financeAmount).toBe(850000)
  })
})
describe('finance approved, then the deal changed', () => {
  it('flags a new model or a bigger loan only', () => {
    expect(finRecheck(B, { model: 'L07' })).toBe('เปลี่ยนรุ่นจาก S07 Pro เป็น L07 Pro')
    expect(finRecheck(B, { financeAmount: 900000 })).toBe('ยอดจัดเพิ่มจาก ฿800,000 เป็น ฿900,000')
    for (const p of [{ financeAmount: 700000 }, { financeAmount: 800500 }, { model: 'DEEPAL S07 Pro' }, { colorOut: 'ดำ' }, { financeAmount: 9e5, approveDate: '2026-12-20' }, { financeAmount: 9e5, financeCo: 'TTB' }, { model: 'L07', status: 'ส่งมอบแล้ว' }, { model: 'L07', finStatus: 'รอผล' }]) expect(finRecheck(B, p)).toBeUndefined()
    expect(finRecheck({ ...B, finStatus: 'รอผล' }, { model: 'L07' })).toBeUndefined()
    expect(finRecheck()).toBeUndefined()
  })
  it('a new result clears it; the next step says so', () => {
    const f = { ...B, finRecheck: 'x' }
    expect(finRecheck(f, { approveDate: '2026-12-20' })).toBe('')
    expect(finRecheck(f, { notes: 'a' })).toBeUndefined()
    expect(withFinRecheck(B, { colorOut: 'ดำ' })).toEqual({ colorOut: 'ดำ' })
    expect(bookingNextStep(f, '2026-12-22').text).toContain('x')
    expect(bookingNextAction(f, '2026-12-22').key).toBe('finok')
    expect(finBookingPlan('approved', { id: 'a', bookingId: 'b', bank: 'KTB' }, { bookings: [f], today: '2026-12-22' }).patch.finRecheck).toBe('')
    expect(finBookingPlan('approved', { id: 'a', bookingId: 'b', bank: 'KTB' }, { bookings: [B], today: '2026-12-22' })).toBe(null)
  })
})
