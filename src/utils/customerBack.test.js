import { describe, it, expect } from 'vitest'
import { plateCash, refundCash } from './customerBack.js'
import { moneyRows, profitOf } from './moneyBook.js'
import { journalOf } from './journalBook.js'
import { bankBooks } from './bankBooks.js'

const row = { id: 'b', delivered: true, date: '2026-12-10', deliveryDate: '2026-12-10', custName: 'คุณ มาลี ดี', redDep: 3000, redDepBack: '2026-12-25' }
const R = o => ({ id: 'r', status: 'transferred', txDate: '2026-12-26', customer: 'มาลี ดี', amount: 3000, type: 'คืนมัดจำป้ายแดง', ...o })
describe('เงินที่คืนลูกค้า', () => {
  it('มัดจำป้ายแดงเข้าวันส่งมอบ ออกวันที่คืน คันเก่าไม่นับ', () => {
    expect(plateCash([row]).map(x => [x.type, x.date])).toEqual([['income', '2026-12-10'], ['expense', '2026-12-25']])
    expect(plateCash([{ id: 'x', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-10', sale: { redPlateDeposit: 3000 }, redDepositBackDate: '' }])).toHaveLength(1)
    expect(plateCash([{ ...row, date: '2026-11-10', deliveryDate: '2026-11-10' }, { ...row, delivered: false }])).toEqual([])
  })
  it('คำขอคืนเงินที่จดไว้ที่อื่นแล้วไม่นับซ้ำ', () => {
    expect(refundCash([R()], { rows: [row] })).toEqual([])
    expect(refundCash([R(), R({ id: 'r2' })], { rows: [row] })).toHaveLength(1)
    expect(refundCash([R({ status: 'approved' }), R({ deleted: true })])).toEqual([])
    expect(refundCash([R({ type: 'คืนมัดจำ' })], { deposits: [{ customer: 'มาลี ดี', amount: 3000, status: 'refunded', refundDate: '2026-12-24' }] })).toEqual([])
  })
  it('เข้ากระแสเงินสด กระทบยอด และสมุดรายวันเท่ากัน ไม่แตะกำไร', () => {
    const raw = { sales: [row], refunds: [R({ customer: 'สมชาย', amount: 1070, type: 'คืนค่าบริการ' })] }, T = '2026-12-31'
    expect(moneyRows(raw, T).filter(r => r.cat !== 'vehicle_sale' && r.cat !== 'cogs').reduce((a, r) => a + (r.type === 'income' ? 1 : -1) * r.amount, 0)).toBe(-1070)
    expect(profitOf(raw, '2026-12').opex).toBe(0)
    const j = journalOf(raw, { ym: '2026-12', today: T, vat: { service: 'in' } }), d = j.docs.find(x => /คืนค่าบริการ/.test(x.desc))
    expect(d.lines.map(l => [l.acc, l.dr - l.cr])).toEqual([['service', 1000], ['vatout', 70], ['bank', -1070]])
    expect(bankBooks({ refunds: raw.refunds }, T)).toMatchObject([{ kind: 'refund', amount: -1070 }])
  })
})
