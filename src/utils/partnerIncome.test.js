import { describe, it, expect } from 'vitest'
import { commIncome, brandCash } from './partnerIncome.js'
import { otherIncome } from './opex.js'
import { moneyRows, profitOf } from './moneyBook.js'
import { salesRowsFromBookings } from './salesRows.js'

const b = (id, o = {}) => ({ id, status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-02', bookingDate: '2026-11-20', price: 1000000, cost: 950000, financeCo: 'กสิกร', commPaidDate: '2026-12-20', commPaidAmount: 5000, commWht: 150, ...o })
const pol = [{ id: 'p1', insurer: 'วิริยะ', commPaidDate: '2026-12-21', commPaidAmount: 2000 }, { id: 'p2', insurer: 'วิริยะ', commission: 900 }]
describe('เงินที่ไฟแนนซ์ ประกัน และค่ายจ่ายแล้ว', () => {
  const sales = salesRowsFromBookings([b('1'), b('2'), b('3', { commPaidDate: '' }), b('4', { commPaidAmount: 0 })])
  it('รวมตามบริษัทและวันที่ แยกยอดก่อนหักภาษีกับเงินเข้าจริง', () => {
    const c = commIncome(sales, pol)
    expect(c.map(x => [x.date, x.amt, x.net, x.desc])).toEqual([['2026-12-20', 10000, 9700, 'ค่าคอมไฟแนนซ์ กสิกร (2 คัน)'], ['2026-12-21', 2000, 2000, 'ค่าคอมประกัน วิริยะ (1 กรมธรรม์)']])
  })
  it('กำไรนับยอดก่อนหักภาษี กระแสเงินสดนับเงินที่เข้าจริง', () => {
    expect(profitOf({ sales, policies: pol }, '2026-12')).toMatchObject({ other: 12000, net: 4 * 50000 + 12000 })
    const cash = moneyRows({ sales, policies: pol }, '2026-12-29').filter(r => r.cat === 'other_income')
    expect(cash.map(r => r.amount)).toEqual([9700, 2000])
  })
  it('กรอกเองไว้แล้วยอดเดียวกันไม่นับซ้ำ รายได้อื่นยังอยู่', () => {
    const manual = [{ type: 'income', cat: 'other_income', date: '2026-12-22', amount: 9700, desc: 'ค่าคอมกสิกร' }, { type: 'income', cat: 'other_income', date: '2026-12-22', amount: 300, desc: 'ขายเศษเหล็ก' }]
    expect(otherIncome(manual, [], [], commIncome(sales, [])).reduce((a, e) => a + e.amt, 0)).toBe(10300)
  })
  it('เงินจากค่ายเข้ากระแสเงินสดแต่ไม่เข้ากำไร', () => {
    const raw = { warranty: [{ status: 'reimbursed', reimbursedAt: '2026-12-10', reimbursedAmount: 1500 }, { status: 'approved', reimbursedAmount: 9 }], programs: [{ name: 'ปีใหม่', claimPer: 10000, claimed: { a: '2026-12-11', c: '2026-12-11' } }] }
    expect(brandCash(raw.warranty, raw.programs).map(x => x.amt)).toEqual([1500, 20000])
    expect(moneyRows(raw, '2026-12-29').map(r => r.amount)).toEqual([1500, 20000]); expect(profitOf(raw, '2026-12').other).toBe(0)
  })
})

import { accountantPack } from './accountantPack.js'
it('ชุดส่งผู้ทำบัญชีมีแผ่นค่าคอมที่รับแล้ว พร้อมภาษีที่ถูกหัก', () => {
  const sales = salesRowsFromBookings([b('1'), b('2')]), r = accountantPack({ sales }, { ym: '2026-12', today: '2026-12-29' })
  const s = r.sheets.find(x => x.name === 'ค่าคอมที่รับแล้ว')
  expect(s.data[0]).toMatchObject({ 'ก่อนหักภาษี': 10000, 'ถูกหักภาษีไว้': 300, 'เข้าบัญชีจริง': 9700 }); expect(r.todo.join()).toContain('ค่าคอม')
})
