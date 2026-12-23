import { describe, it, expect } from 'vitest'
import { docQuoteNext } from './docQuoteNext.js'

const c = { id: 'c1', firstName: 'มานะ', lastName: 'ใจดี', phone: '081-111-1111', interestedModel: 'S05', interestedVariant: 'S05 BEV MAX' }
const today = '2026-12-24', ti = [{ id: 't1', customerId: 'c1', oldCar: 'Vios', offerPrice: 300000, outstandingLoan: 50000, status: 'offered', date: today }]
const q = { id: 'q1', customerId: 'c1', brand: 'DEEPAL', model: 'S05', variant: 'BEV MAX', status: 'sent', basePrice: 899000, tradeIn: 0, downPayment: 200000, term: 60, createdDate: '2026-12-20' }

describe('บันทึกเอกสารแล้วทำใบเสนอต่อ', () => {
  it('ยังไม่มีใบเสนอ → ใบใหม่ รุ่นที่สนใจ บอกยอดเทิร์น', () => {
    const n = docQuoteNext({ category: 'trade_in' }, c, { tradeIns: ti, today })
    expect(n).toMatchObject({ kind: 'new', line: 'ออกใบเสนอ 0811111111 S05 BEV MAX', prefill: { customerId: 'c1', interestedModel: 'S05 BEV MAX' } })
    expect(n.label).toContain('250,000')
  })
  it('มีใบเสนอที่ยังไม่หักเทิร์น → ออกใบใหม่จากใบเดิม ตัวเลขเดิมครบ', () => {
    const n = docQuoteNext({ category: 'trade_in' }, c, { quotes: [q], tradeIns: ti, today })
    expect(n).toMatchObject({ kind: 'redo', prefill: { fromQuote: 'q1', tradeIn: 250000, downPayment: 200000, term: 60 }, line: 'ออกใบเสนอ 0811111111 S05 BEV MAX' })
    expect(docQuoteNext({ category: 'trade_in' }, c, { quotes: [{ ...q, tradeIn: 250000 }], tradeIns: ti, today }).kind).toBe('open')
    expect(docQuoteNext({ category: 'trade_in' }, c, { quotes: [q], today }).kind).toBe('open') // ยังไม่ตีราคา
  })
  it('ทดลองขับ = รุ่นที่ขับ · เอกสารลูกค้ามีใบเสนอแล้ว = ไม่ชวนซ้ำ', () => {
    expect(docQuoteNext({ category: 'testdrive_form', td: { model: 'S07' } }, c, { quotes: [q], today })).toMatchObject({ kind: 'new', prefill: { interestedModel: 'S07' } })
    expect(docQuoteNext({ category: 'customer_doc' }, c, { quotes: [q], today })).toBe(null)
    expect(docQuoteNext({ category: 'customer_doc' }, { ...c, interestedModel: '', interestedVariant: '' }, { today })).toMatchObject({ kind: 'new', line: '' })
  })
  it('มีใบจองค้าง / ไม่รู้ลูกค้า / เอกสารอื่น = ไม่มีปุ่ม · ใบเก่าเกิน 90 วันไม่นับ', () => {
    expect(docQuoteNext({ category: 'trade_in' }, c, { booked: true })).toBe(null)
    expect(docQuoteNext({ category: 'trade_in' }, null)).toBe(null)
    expect(docQuoteNext({ category: 'payment_slip' }, c)).toBe(null)
    expect(docQuoteNext({ category: 'trade_in' }, c, { quotes: [{ ...q, createdDate: '2026-08-01' }], today }).kind).toBe('new')
  })
})
