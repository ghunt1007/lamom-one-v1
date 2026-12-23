// (v1.0.2873) ยอดปิดบัญชีรถเก่าใกล้หมดอายุ → เตือนขอยอดใหม่
import { it, expect } from 'vitest'
import { payoffExpiring, tradeInMorningLines } from './tradeInQuote.js'
const t = o => ({ customer: 'วิภา ใจดี', status: 'accepted', outstandingLoan: 312000, offerPrice: 400000, date: '2026-12-20', payoffUntil: '2026-12-25', ...o })
it('เฉพาะที่ยังไม่รับรถ มีหนี้ และใกล้หมด', () => {
  const T = '2026-12-23'
  expect(payoffExpiring([t({}), t({ payoffUntil: '2026-12-22' }), t({ payoffUntil: '2026-12-31' }), t({ payoffUntil: '2026-11-01' }), t({ status: 'received' }), t({ outstandingLoan: 0 }), t({ deleted: true }), t({ payoffUntil: '' })], T).map(x => x.left)).toEqual([-1, 2])
  expect(tradeInMorningLines([t({})], T)).toEqual(['🏦 ยอดปิดบัญชีรถเก่าใกล้หมดอายุ 1 ราย — ขอยอดใหม่จากไฟแนนซ์เดิม', '  • วิภา ใจดี · 312,000 บาท · เหลือ 2 วัน'])
  expect(tradeInMorningLines([], T)).toEqual([])
})
