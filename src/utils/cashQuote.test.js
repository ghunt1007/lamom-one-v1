import { salesSteps } from './salesBoost.js'
import { parseLamiCommand, quotePrefill } from './lamiCommands.js'
import { describe, it, expect } from 'vitest'
import { parseQuoteCreate, quoteRecordFromLine } from './quoteLineCmd.js'
import { quoteToWizard, quickBookingFields } from './quoteToBooking.js'
import { quoteText } from './quoteText.js'
import { paperBookingPrefill } from './paperBooking.js'
import { isCashBooking, saleTotals } from './saleDoc.js'

const v = { brand: 'DEEPAL', model: 'S07', variant: '', price: 1000000 }
const rec = quoteRecordFromLine({ name: 'สมชาย', v, rate: 2.79, cash: true, today: '2026-12-23', validUntil: '2027-01-22' })
describe('ซื้อเงินสด (v1.0.2826)', () => {
  it('LINE command understands cash', () => {
    for (const t of ['ออกใบเสนอ สมชาย S07 เงินสด', 'ออกใบเสนอ สมชาย S07 ซื้อสด', 'ออกใบเสนอ สมชาย S07 ลด 20000 สด']) {
      const c = parseQuoteCreate(t); expect(c.cash).toBe(true); expect(c.words).toBe('สมชาย S07')
    }
    expect(parseQuoteCreate('ออกใบเสนอ สดใส S07').cash).toBeUndefined()
    expect(parseQuoteCreate('ออกใบเสนอ สมชาย S07').cash).toBeUndefined()
  })
  it('the quote has no instalments', () => {
    expect(rec).toMatchObject({ payType: 'cash', downPayment: 0, term: 0, rate: null, monthlyPayment: 0, finalPrice: 1002900 })
    const t = quoteText(rec, [])
    expect(t).toContain('💵 ชำระเงินสด'); expect(t).not.toMatch(/ผ่อน|ค่างวด/)
  })
  it('booking from it is a cash booking', () => {
    const w = quoteToWizard({ ...rec, id: 'q1' }, [])
    expect(w.cash).toBe(true)
    const b = quickBookingFields(w)
    expect(b).toMatchObject({ finStatus: 'ซื้อสด', financeCo: 'ซื้อสด', financeAmount: 0, installments: 0, monthly: 0, quotationId: 'q1' })
    expect(isCashBooking(b)).toBe(true); expect(saleTotals(b).cash).toBe(true)
  })
  it('finance quotes are unchanged', () => {
    const f = quoteRecordFromLine({ name: 'ก', v, rate: 2.79, today: '2026-12-23' })
    expect(f.term).toBe(60); expect(f.monthlyPayment).toBeGreaterThan(0); expect('payType' in f).toBe(false)
  })
  it('paper booking form marked cash', () => {
    const bf = { model: 'S07', price: 1000000, down: 1000000 }
    expect(paperBookingPrefill({ ...bf, financeCo: 'ซื้อสด' })).toMatchObject({ cash: true, down: 0 })
    expect(paperBookingPrefill({ ...bf, financeCo: 'เงินสด' }).financeCo).toBeUndefined()
    expect(paperBookingPrefill({ ...bf, financeCo: 'TTB' })).toMatchObject({ financeCo: 'TTB' })
  })
  it('sales journey skips finance for the latest cash quote', () => {
    const c = { id: 'c1', stage: 'pp', lastContactAt: 'x' }, base = { customerId: 'c1', status: 'accepted' }, td = [{ customerId: 'c1', status: 'done' }]
    const cashQ = { ...base, payType: 'cash', createdDate: '2026-12-20' }, finQ = { ...base, monthlyPayment: 9000, createdDate: '2026-12-22' }
    expect(salesSteps(c, { quotes: [cashQ], testDrives: td }).next.key).toBe('book')
    expect(salesSteps(c, { quotes: [cashQ, finQ], testDrives: td }).next.key).toBe('fin')
  })
  it('LAMI opens the form with cash ticked', () => {
    const custs = [{ id: 'c1', firstName: 'สมชาย', lastName: 'ใจดี', phone: '0811111111' }]
    expect(quotePrefill(parseLamiCommand('ทำใบเสนอราคาให้สมชาย S07 เงินสด', custs)[0]).payType).toBe('cash')
    expect(quotePrefill(parseLamiCommand('ทำใบเสนอราคาให้สมชาย S07', custs)[0]).payType).toBeUndefined()
  })
})
