import { describe, it, expect } from 'vitest'
import { usedCost, usedProfit, usedDays, usedSummary, usedIncome, askChange, priceAge, usedAges, prepState, prepTap, slowStep } from './usedCost.js'
import { otherIncome } from './opex.js'
import { profitOf, moneyRows } from './moneyBook.js'
import { stockAsOf } from './stockAsOf.js'

const T = '2026-12-29'
const c = x => ({ id: 'u', brand: 'Mazda', model: '2', plate: '1กก 1', appraisal: 200000, asking: 260000, status: 'for_sale', date: '2026-12-01', fixes: [{ what: 'ทำสี', cost: 8000, date: '2026-12-03', booked: 'yes' }, { what: 'ยาง', cost: 6000, date: '2026-12-05', booked: 'no' }], ...x })
const sold = c({ status: 'sold', sold: 250000, soldDate: '2026-12-20' })
describe('ทุนและกำไรรถมือสอง', () => {
  it('หักค่าปรับสภาพ', () => {
    expect(usedCost(c())).toBe(214000); expect(usedProfit(c())).toBe(46000); expect(usedProfit(sold)).toBe(36000)
    expect(usedProfit(c({ appraisal: 0 }))).toBe(null); expect(usedProfit(c({ asking: 0 }))).toBe(null)
    expect(usedSummary([sold, c({ status: 'sold', sold: 9, appraisal: 0 }), c({ readyDate: '2026-12-05' })])).toEqual({ profit: 36000, blind: 1, prep: 4 })
  })
  it('ทบทวนราคาทุก 14 วัน นับจากวันที่เปลี่ยนราคาล่าสุด', () => {
    expect(priceAge(c({ readyDate: '2026-12-05' }), T)).toEqual({ days: 24, due: true, was: 0 })
    const p = askChange(c(), 250000, '2026-12-20')
    expect(p).toEqual({ askLog: [{ at: '2026-12-20', from: 260000, to: 250000 }] })
    expect(priceAge(c({ asking: 250000, ...p }), T)).toEqual({ days: 9, due: false, was: 260000 })
    expect(askChange(c(), 260000, T)).toEqual({}); expect(askChange(c({ asking: 0 }), 260000, T)).toEqual({})
    expect(priceAge(sold, T)).toBe(null)
    expect(usedAges([c(), c({ date: '2026-11-15' }), c({ date: '2026-10-01' }), sold], T)).toEqual([1, 1, 1])
  })
  it('จำนวนวัน', () => {
    expect(usedDays(c({ status: 'inspection' }), T)).toMatchObject({ days: 28, late: true })
    expect(usedDays(c({ readyDate: '2026-12-05' }), T)).toMatchObject({ days: 28, prep: 4, late: false })
    expect(usedDays(sold, T).text).toBe('ขายได้ใน 19 วัน')
  })
  it('เข้ากำไรขาดทุนและเงินเข้าออก ค่าซ่อมที่เบิกไปแล้วไม่หักซ้ำ', () => {
    expect(usedIncome([sold])[0].amt).toBe(44000)
    expect(profitOf({ used: [sold] }, '2026-12')).toMatchObject({ other: 44000, net: 44000 })
    expect(profitOf({ used: [sold], claims: [{ status: 'paid', date: '2026-12-03', amount: 8000 }] }, '2026-12').net).toBe(36000)
    expect(moneyRows({ used: [sold] }, T).map(r => [r.type, r.amount]).sort()).toEqual([['expense', 206000], ['income', 250000]])
    expect(otherIncome([{ type: 'income', cat: 'other_income', date: '2026-12-21', amount: 44000, desc: 'กำไรรถมือสอง' }], [], [sold]).length).toBe(1)
    expect(usedIncome([c({ status: 'sold', sold: 100000, soldDate: '2026-12-20' })])[0].amt).toBe(-106000)
  })
  it('สต็อกวันตัดยอดนับรถเทิร์นที่รับแล้วแม้ยังไม่ตั้งขาย และรวมค่าปรับสภาพถึงวันนั้น', () => {
    const s = stockAsOf({ used: [c({ status: 'inspection', tradeInId: 't' }), c({ status: 'inspection' })] }, '2026-12-04')
    expect(s.rows.map(r => r.cost)).toEqual([208000])
  })
})
describe('ขั้นเตรียมรถก่อนขาย', () => {
  const car = { status: 'inspection', date: '2026-12-20' }
  it('บอกขั้นปัจจุบันและค้างกี่วัน กดซ้ำคือยกเลิก', () => {
    expect(prepState(car, '2026-12-29')).toMatchObject({ now: { key: 'check' }, stuck: 9, done: false })
    const c = { ...car, ...prepTap(car, 'check', '2026-12-25', 'กมล') }
    expect(prepState(c, '2026-12-29')).toMatchObject({ now: { key: 'repair' }, stuck: 4 })
    expect(prepState({ ...c, ...prepTap(c, 'check', '2026-12-26') }, '2026-12-29').now.key).toBe('check')
    expect(prepState({ status: 'sold' }, '2026-12-29')).toBeNull()
  })
  it('ขั้นที่ช้าที่สุด ต้องมีครบ 3 คัน', () => {
    const f = { ...car, prep: { check: { at: '2026-12-21' }, repair: { at: '2026-12-26' }, clean: { at: '2026-12-27' }, paper: { at: '2026-12-27' } } }
    expect(slowStep([f, f])).toBeNull(); expect(slowStep([f, f, f])).toEqual({ label: 'ซ่อมและทำสี', days: 5 })
  })
})
