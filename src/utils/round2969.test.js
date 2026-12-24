import { describe, it, expect } from 'vitest'
import { parsePayChange, payChangeAnswer } from './payChange.js'
import { factsIn, parseCustFacts, factsLabel } from './custFacts.js'
import { custAsk, custAskLine } from './custAsk.js'
import { promoAnswer } from './promoQuestions.js'
import { parsePayCustomer } from './payQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.2969 คิดค่างวดต่อจากใบเดิมของลูกค้า', () => {
  it('อ่านคำถาม', () => {
    expect(parsePayChange('ถ้ามาลีดาวน์เพิ่มอีกแสนงวดเหลือเท่าไหร่')).toEqual({ q: 'มาลี', down: 100000 })
    expect(parsePayChange('มาลีลดดาวน์ 5 หมื่น งวดเท่าไหร่')).toEqual({ q: 'มาลี', down: -50000 })
    expect(parsePayChange('ลดราคาให้มาลีอีก 20000 ผ่อนเหลือเท่าไหร่')).toEqual({ q: 'มาลี', cut: 20000 })
    expect(parsePayChange('มาลีเปลี่ยนเป็น 72 งวดผ่อนเท่าไหร่')).toEqual({ q: 'มาลี', months: 72 })
    for (const x of ['ดาวน์แสน ผ่อนเท่าไหร่', 'S07 ลด 20000 ผ่อนเท่าไหร่', 'มาลีผ่อนเท่าไหร่', 'มาลีขอลด 20000']) expect(parsePayChange(x)).toBeNull()
    expect(parsePayCustomer('มาลีอยากดาวน์ 200000 งวดเท่าไหร่')).toEqual({ q: 'มาลี', rest: 'ดาวน์ 200000' })
    expect(parseLineCommand('มาลีดาวน์เพิ่มอีก 50000 งวดเท่าไหร่').change).toEqual({ q: 'มาลี', down: 50000 })
  })
  const quote = { createdDate: '2026-12-20', finalPrice: 1000000, downPayment: 200000, term: 84, rate: 3, monthlyPayment: Math.round(800000 * 1.21 / 84) }
  it('ใบเสนอ: ดาวน์เพิ่มแสน', () => {
    const r = payChangeAnswer({ q: 'มาลี', down: 100000 }, { quotes: [quote] })
    expect(r.text).toContain('฿' + Math.round(700000 * 1.21 / 84).toLocaleString('en-US'))
    expect(r.text).toContain('฿200,000 → ฿300,000'); expect(r.text).toContain('ลดลง')
    expect(r.next[0]).toBe('แก้ใบเสนอ มาลี ดาวน์ 300000')
    expect(parseLineCommand(r.next[0])).toMatchObject({ type: 'quotecreate', downAmount: 300000 })
  })
  it('ใบจองมาก่อนใบเสนอ · ส่งมอบแล้วไม่ใช้ · ไม่มีฐาน = บอกตรงๆ', () => {
    const b = { price: 900000, down: 100000, financeAmount: 800000, installments: 60, interestRate: 2, monthly: Math.round(800000 * 1.1 / 60), status: 'จอง' }
    expect(payChangeAnswer({ q: 'ก', down: 50000 }, { b, quotes: [quote] }).text).toContain('คิดจากใบจอง')
    expect(payChangeAnswer({ q: 'ก', down: 50000 }, { b: { ...b, status: 'ส่งมอบแล้ว' }, quotes: [quote] }).text).toContain('คิดจากใบเสนอราคา 20/12/')
    expect(payChangeAnswer({ q: 'ก', down: 50000 }, {}).text).toContain('ยังไม่มีใบเสนอ')
    expect(payChangeAnswer({ q: 'ก', down: -500000 }, { quotes: [quote] }).text).toContain('คิดไม่ได้')
  })
})
describe('v1.0.2969 ชื่อเล่น · โปรเดือนหน้า · ราคาจากใบเสนอ', () => {
  it('ชื่อเล่นลงแฟ้ม', () => {
    expect(factsIn('ชื่อเล่นแอน')).toEqual({ nickname: 'แอน' })
    expect(parseCustFacts('มาลีชื่อเล่นว่าแอน')).toMatchObject({ q: 'มาลี', facts: { nickname: 'แอน' } })
    expect(factsLabel({ nickname: 'แอน' })).toContain('ชื่อเล่น แอน')
    expect(custAsk('มาลีชื่อเล่นอะไร')).toEqual({ who: 'มาลี', topic: 'nick' })
    expect(custAskLine('nick', { c: { firstName: 'มาลี', nickname: 'แอน' } })).toContain('แอน')
  })
  it('โปรเดือนหน้า', () => {
    const p = (title, dateFrom, dateTo) => ({ title, type: 'brand', amount: 10000, brand: 'DEEPAL', models: ['S07'], dateFrom, dateTo, status: 'active' })
    const spec = { model: '', brand: '', nextMonth: true }, type = promoAnswer({ programs: [], spec, today: '2026-12-24' })
    expect(type.text).toContain('ยังไม่มีโปรของเดือนหน้า (01/2570)')
    expect(parseLineCommand('โปรเดือนหน้ามีอะไร')).toEqual({ type: 'promo', q: 'เดือนหน้า' })
    const r = promoAnswer({ programs: [p('มกรา', '2027-01-01', '2027-01-31'), p('ธันวา', '2026-12-01', '2026-12-31'), p('ไม่บอกวันหมด', '2026-12-01', '')], spec, today: '2026-12-24' }).text
    expect(r).toContain('มกรา'); expect(r).not.toContain('ธันวา'); expect(r).not.toContain('ไม่บอกวันหมด')
  })
  it('ถามราคาของลูกค้าที่มีแค่ใบเสนอ', () => {
    expect(custAskLine('price', { c: { firstName: 'มาลี' }, quotes: [{ createdDate: '2026-12-20', finalPrice: 950000 }] })).toContain('฿950,000')
  })
})
