import { describe, it, expect } from 'vitest'
import { maybeQuoteQuestion, parseQuoteSpec, quoteStats, quoteBriefText, quoteFollowUps, quotePageQuery, quoteDueToday } from './quoteQuestions.js'

const T = '2026-11-12'
const Q = [
  { id: 'a', customerName: 'คุณเอ', vehicleLabel: 'AION V', status: 'draft', createdDate: '2026-11-10', validUntil: '2026-12-10', finalPrice: 1000000 },
  { id: 'b', customerName: 'คุณบี', vehicleLabel: 'S07', status: 'sent', createdDate: '2026-11-01', sentDate: '2026-11-05', validUntil: '2026-11-15', finalPrice: 900000 },
  { id: 'c', customerName: 'คุณซี', status: 'accepted', createdDate: '2026-11-02', validUntil: '2026-12-02' },
  { id: 'd', customerName: 'คุณดี', status: 'accepted', bookingId: 'bk1', createdDate: '2026-11-02', validUntil: '2026-12-02' },
  { id: 'e', customerName: 'คุณอี', status: 'sent', createdDate: '2026-09-01', validUntil: '2026-10-01' },
  { id: 'f', customerName: 'คุณเอฟ', status: 'draft', deleted: true, createdDate: '2026-11-11', validUntil: '2026-12-11' },
  { id: 'g', customerName: 'คุณจี', status: 'rejected', createdDate: '2026-11-11', validUntil: '2026-12-11' },
]

describe('quoteQuestions', () => {
  it('detects questions, not create commands', () => {
    expect(maybeQuoteQuestion('ใบเสนอราคาค้างอยู่กี่ใบ')).toBe(true)
    expect(maybeQuoteQuestion('ใบเสนอราคาไหนใกล้หมดอายุ')).toBe(true)
    expect(maybeQuoteQuestion('สร้างใบเสนอราคาให้คุณเอ')).toBe(false)
    expect(maybeQuoteQuestion('ราคา AION V เท่าไหร่')).toBe(false)
  })
  it('parses focus', () => {
    expect(parseQuoteSpec('ใบเสนอราคาไหนใกล้หมดอายุ').focus).toBe('expiring')
    expect(parseQuoteSpec('ใบเสนอราคาที่ยังไม่ได้ส่ง').focus).toBe('unsent')
    expect(parseQuoteSpec('ใบเสนอราคาที่ส่งแล้วรอคำตอบ').focus).toBe('waiting')
    expect(parseQuoteSpec('ใบเสนอราคาค้างอยู่กี่ใบ').focus).toBe('all')
  })
  it('groups open quotes', () => {
    const st = quoteStats({ quotes: Q, today: T })
    expect(st.total).toBe(6)
    expect(st.unsent.map(q => q.id)).toEqual(['a'])
    expect(st.waiting.map(q => q.id)).toEqual(['b'])
    expect(st.waiting[0]._days).toBe(7)
    expect(st.expiring.map(q => [q.id, q._left])).toEqual([['b', 3]])
    expect(st.expired.map(q => q.id)).toEqual(['e'])
    expect(st.toBook.map(q => q.id)).toEqual(['c'])
    expect(st.openValue).toBe(1900000)
  })
  it('writes a summary with DD/MM/YYYY and focus filters', () => {
    const st = quoteStats({ quotes: Q, today: T })
    const all = quoteBriefText(st)
    expect(all).toContain('คุณซี')
    expect(all).toMatch(/15\/11\/(2026|2569)/)
    expect(all).toContain('1,900,000')
    expect(all).toContain('หมดอายุแล้ว 1 ใบ')
    const exp = quoteBriefText(st, { focus: 'expiring' })
    expect(exp).toContain('คุณบี')
    expect(exp).not.toContain('คุณเอ ')
    expect(quoteFollowUps(st, { focus: 'expiring' })).not.toContain('ใบเสนอราคาไหนใกล้หมดอายุ')
    expect(quotePageQuery(st, { focus: 'all' })).toBe('accepted')
    expect(quotePageQuery(st, { focus: 'unsent' })).toBe('draft')
  })
  it('handles empty and all-done', () => {
    expect(quoteBriefText(quoteStats({ quotes: [], today: T }))).toContain('ยังไม่มีใบเสนอราคา')
    const done = quoteStats({ quotes: [Q[3]], today: T })
    expect(quoteBriefText(done)).toContain('ไม่มีใบเสนอราคาค้าง')
    expect(quoteBriefText(done, { focus: 'unsent' })).toContain('ส่งครบทุกใบแล้ว')
  })
})

describe('quoteDueToday', () => {
  it('lists accepted-not-booked first, then quotes expiring within 3 days', () => {
    const r = quoteDueToday(Q, T)
    expect(r.map(q => [q.id, q._why])).toEqual([['c', 'book'], ['b', 'expiring']])
    expect(quoteDueToday(Q, T, 2).map(q => q.id)).toEqual(['c'])
  })
})

// (v1.0.2468) แคมเปญในใบเสนอใกล้หมด
import { quoteDueToday as _qdt, promoUntilOf as _puo, quotePromoLeft as _qpl } from './quoteQuestions.js'
describe('promo ending quotes', () => {
  it('promoUntilOf picks the earliest end date', () => {
    expect(_puo([{ dateTo: '2027-01-31' }, { dateTo: '2026-12-31' }, {}])).toBe('2026-12-31')
    expect(_puo([{}])).toBe('')
  })
  it('flags open quotes whose campaign ends within 3 days, not duplicating expiring ones', () => {
    const qs = [
      { id: 'a', status: 'sent', sentDate: '2026-12-20', validUntil: '2027-01-19', promoUntil: '2026-12-31' },
      { id: 'b', status: 'sent', sentDate: '2026-12-01', validUntil: '2026-12-30', promoUntil: '2026-12-31' },
      { id: 'c', status: 'draft', createdDate: '2026-12-20', validUntil: '2027-01-19', promoUntil: '2027-01-31' },
      { id: 'd', status: 'rejected', validUntil: '2027-01-19', promoUntil: '2026-12-31' },
    ]
    const r = _qdt(qs, '2026-12-29')
    expect(r.filter(q => q._why === 'promo').map(q => q.id)).toEqual(['a'])
    expect(r.find(q => q.id === 'a')._promoLeft).toBe(2)
    expect(r.find(q => q.id === 'b')._why).toBe('expiring')
    expect(_qpl({ promoUntil: '' }, '2026-12-29')).toBe(null)
  })
})
import { quoteValidThru as _qvt } from './quoteQuestions.js'
describe('quoteValidThru', () => {
  it('uses campaign end when earlier', () => {
    expect(_qvt({ validUntil: '2027-01-19', promoUntil: '2026-12-31' })).toEqual({ date: '2026-12-31', promo: true })
    expect(_qvt({ validUntil: '2026-12-25', promoUntil: '2026-12-31' })).toEqual({ date: '2026-12-25', promo: false })
    expect(_qvt({ validUntil: '' })).toEqual({ date: '', promo: false })
  })
})
import { quoteBriefText as _qbt, quoteStats as _qs } from './quoteQuestions.js'
describe('quoteBriefText promo section', () => {
  it('lists quotes whose campaign ends within 7 days', () => {
    const t = _qbt(_qs({ quotes: [{ id: 'a', customerName: 'วิภา', status: 'sent', sentDate: '2026-12-20', validUntil: '2027-01-19', promoUntil: '2026-12-31' }], today: '2026-12-27' }))
    expect(t).toContain('🎯 แคมเปญในใบจะหมดใน 7 วัน')
    expect(t).toContain('อีก 4 วัน')
  })
})
import { quoteFollowItems as _qfi } from './quoteQuestions.js'
describe('quoteFollowItems one per customer', () => {
  it('keeps the most urgent quote of a customer', () => {
    const r = _qfi([
      { id: 'old', customerId: 'c1', status: 'sent', sentDate: '2026-12-01', createdDate: '2026-12-01', validUntil: '2027-01-30' },
      { id: 'new', customerId: 'c1', status: 'sent', sentDate: '2026-12-10', createdDate: '2026-12-10', validUntil: '2026-12-22' },
      { id: 'x', customerId: 'c2', status: 'sent', sentDate: '2026-12-01', createdDate: '2026-12-01', validUntil: '2027-01-30' },
    ], '2026-12-20')
    expect(r.map(q => q.id).sort()).toEqual(['new', 'x'])
    expect(r.find(q => q.id === 'new')._more).toBe(1)
  })
})
