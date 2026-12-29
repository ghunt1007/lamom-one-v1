import { describe, it, expect } from 'vitest'
import { opexEntries, spreadOf } from './opex.js'
import { journalOf } from './journalBook.js'
import { moneyRows } from './moneyBook.js'

const m = { id: 'm1', type: 'expense', cat: 'other_exp', date: '2026-11-15', desc: 'ประกันโชว์รูมทั้งปี', amount: 10000, spread: 12 }
describe('จ่ายครั้งเดียวใช้หลายเดือน', () => {
  it('เฉลี่ยลงกำไรทีละเดือน รวมเท่าที่จ่าย เงินสดออกครั้งเดียว', () => {
    const e = opexEntries([], [], [], [], [], [m])
    expect([e.length, e[0].month, e[0].date, e.at(-1).month]).toEqual([12, '2026-11', '2026-11-15', '2027-10'])
    expect(Math.round(e.reduce((a, x) => a + x.amt, 0) * 100)).toBe(1000000)
    expect(moneyRows({ manual: [m] }, '2026-12-29').map(r => r.amount)).toEqual([10000])
  })
  it('ไม่ยุ่งกับรายการอื่น', () => expect([spreadOf({ ...m, spread: 1 }), spreadOf({ ...m, cat: 'staff_loan' }), spreadOf({ ...m, poId: 'x' }), spreadOf({ ...m, type: 'income' })]).toEqual([null, null, null, null]))
  it('บัญชี: เดือนที่จ่ายตั้งเป็นจ่ายล่วงหน้า เดือนต่อมาตัดเข้าค่าใช้จ่าย', () => {
    const of = ym => journalOf({ manual: [m] }, { ym, today: '2026-12-29' }).docs.flatMap(d => d.lines).reduce((a, l) => ({ ...a, [l.acc]: Math.round(((a[l.acc] || 0) + l.dr - l.cr) * 100) / 100 }), {})
    expect(of('2026-11')).toEqual({ prepay: 9166.67, bank: -10000, misc: 833.33 })
    expect(of('2026-12')).toEqual({ misc: 833.33, prepay: -833.33 })
  })
})
