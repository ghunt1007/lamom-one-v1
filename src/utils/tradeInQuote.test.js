import { describe, it, expect } from 'vitest'
import { tradeInForCustomer } from './tradeInQuote.js'
describe('tradeInForCustomer (v1.0.2109)', () => {
  const rows = [
    { id: 't1', customerId: 'C1', offerPrice: 300000, outstandingLoan: 50000, oldCar: 'Honda City', status: 'offered', date: '2026-12-10' },
    { id: 't2', customer: 'คุณวิภา ทดสอบ', offerPrice: 200000, status: 'offered', date: '2026-12-11' },
    { id: 't3', customerId: 'C9', offerPrice: 100000, status: 'declined', date: '2026-12-11' },
    { id: 't4', customerId: 'C8', offerPrice: 0, status: 'appraisal' },
  ]
  it('by id, net of loan', () => expect(tradeInForCustomer(rows, { customerId: 'C1' })).toMatchObject({ id: 't1', offer: 300000, net: 250000, car: 'Honda City' }))
  it('by name', () => expect(tradeInForCustomer(rows, { name: 'วิภา ทดสอบ' })?.id).toBe('t2'))
  it('skips declined / no offer', () => {
    expect(tradeInForCustomer(rows, { customerId: 'C9' })).toBe(null)
    expect(tradeInForCustomer(rows, { customerId: 'C8' })).toBe(null)
  })
})

import { tradeInLine } from './tradeInQuote.js'
describe('tradeInLine (v1.0.2113)', () => {
  it('formats latest open trade-in', () => {
    expect(tradeInLine([{ customerId: 'C1', oldCar: 'Honda City', status: 'offered', offerPrice: 300000, outstandingLoan: 50000, date: '2026-12-10' }], { id: 'C1' })).toBe('🔄 รถเทิร์น Honda City · เสนอราคาแล้ว · เสนอ ฿300,000 (สุทธิ ฿250,000)')
    expect(tradeInLine([{ customer: 'วิภา ทดสอบ', oldCar: '—', status: 'appraisal' }], { id: 'X', firstName: 'วิภา', lastName: 'ทดสอบ' })).toBe('🔄 รถเทิร์น · รอประเมิน')
    expect(tradeInLine([{ customerId: 'C1', status: 'declined' }], { id: 'C1' })).toBe('')
  })
})

import { tradeInMorningLines } from './tradeInQuote.js'
describe('tradeInMorningLines (v1.0.2114)', () => {
  it('lists appraisals without a price older than 2 days', () => {
    const l = tradeInMorningLines([
      { customer: 'คุณวิภา ทดสอบ', oldCar: 'Honda City', status: 'appraisal', date: '2026-12-05' },
      { customer: 'มานี', status: 'appraisal', date: '2026-12-11' },
      { customer: 'ปิติ', status: 'offered', offerPrice: 1, date: '2026-12-01' },
    ], '2026-12-12')
    expect(l[0]).toBe('🔄 รถเทิร์นยังไม่ได้ให้ราคา 1 ราย — ขอรูปรถ/ประเมินให้ลูกค้า')
    expect(l[1]).toBe('  • วิภา (Honda City) · 7 วัน')
    expect(tradeInMorningLines([], '2026-12-12')).toEqual([])
  })
})
