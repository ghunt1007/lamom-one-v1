import { describe, it, expect } from 'vitest'
import { inferRate, knownRate, quoteRate, bookingRate } from './installment.js'
import { quoteToWizard, quickBookingFields } from './quoteToBooking.js'
import { mergeQuoteIntoPaper } from './paperBooking.js'
import { ownQuoteRecord, rivalRate, rivalLine } from './docReader.js'

const flat = (loan, r, n) => Math.round(loan * (1 + r / 100 * n / 12) / n)
describe('ผ่อน 0% (v1.0.2825)', () => {
  it('works the rate back from the instalment', () => {
    for (const r of [0, 0.99, 1.99, 2.79, 5.5]) for (const n of [12, 48, 84]) expect(Math.abs(inferRate(700000, n, flat(700000, r, n)) - r)).toBeLessThan(0.02)
    expect(inferRate(700000, 0, 1000)).toBe(null)
    expect(inferRate(700000, 60, 3000)).toBe(null)
    expect(knownRate({ rate: 2.5, loan: 1, months: 1, monthly: 1 })).toBe(2.5)
  })
  const q = { id: 'q', brand: 'DEEPAL', model: 'S07', basePrice: 1000000, finalPrice: 1000000, downPayment: 250000, term: 48, rate: 0, monthlyPayment: flat(750000, 0, 48) }
  it('a 0% quote becomes a 0% booking, not 2.99%', () => {
    const w = quoteToWizard(q, [])
    expect(w.interestRate).toBe(0)
    expect(quickBookingFields(w).interestRate).toBe(0)
    expect(quickBookingFields(w).monthly).toBe(15625)
    expect(mergeQuoteIntoPaper({ model: w.model, interestRate: 2.99 }, w).interestRate).toBe(0)
  })
  it('a quote without a rate still gets the default', () => {
    const w = quoteToWizard({ ...q, rate: 0, monthlyPayment: 0 }, [])
    expect('interestRate' in w).toBe(false)
    expect(quickBookingFields(w).interestRate).toBe(0); expect(quickBookingFields(w).monthly).toBe(0)
    expect(quoteRate({ ...q, rate: 1.5 })).toBe(1.5)
    expect(bookingRate({ interestRate: 0, financeAmount: 0 })).toBe(null)
  })
  it('paper quote: rate from the instalment, never an invented 0%', () => {
    const base = { brand: 'DEEPAL', model: 'S07', price: 1000000, down: 250000, months: 60 }
    expect(ownQuoteRecord({ ...base, monthly: flat(750000, 2.29, 60) }, { id: 'c' }).record.rate).toBeCloseTo(2.29, 1)
    expect(ownQuoteRecord({ ...base, monthly: 12500 }, { id: 'c' }).record.rate).toBe(0)
    const u = ownQuoteRecord(base, { id: 'c' }).record
    expect(u.rate).toBe(null); expect(u.monthlyPayment).toBe(0)
  })
  it('rival 0% offers are recognised', () => {
    const v = { model: 'X', price: 900000, down: 300000, months: 60, monthly: 10000, rate: 0 }
    expect(rivalRate(v)).toBe(0)
    expect(rivalLine(v)).toContain('ดอกเบี้ย 0% 60 งวด')
    expect(rivalLine({ ...v, monthly: 0 })).toContain('ดอกเบี้ย -%')
  })
})
