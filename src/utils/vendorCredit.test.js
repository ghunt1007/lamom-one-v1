import { describe, it, expect } from 'vitest'
import { creditPlan, creditProblem, creditRows, openCredits, paidNet, returnCredit } from './vendorCredit.js'
import { payables } from './payables.js'
import { checkStatement } from './vendorStatement.js'
import { vatRows, pp30Figures } from './taxFigures.js'
import { openBalances } from './openBalances.js'
import { journalOf } from './journalBook.js'

const bill = (id, amt, more = {}) => ({ id, supplier: 'บริษัท ก จำกัด', cat: 'other', status: 'received', billNo: id, billDate: '2026-12-01', billAmount: amt, billVat: 'yes', dueDate: '2026-12-31', ...more })
const cn = (id, amt, more = {}) => ({ id, no: id, date: '2026-12-10', amt, vat: true, why: 'back', ...more })

describe('ใบลดหนี้จากผู้ขาย', () => {
  it('หักบิลต้นทางก่อน จ่ายไปแล้วหักบิลอื่นของรายเดียวกัน ไม่มีก็รอ', () => {
    const own = creditPlan([bill('A', 1070, { credits: [cn('C1', 107)] }), bill('B', 500, { dueDate: '2026-12-05' })])
    expect([own.of.get('A').sum, own.of.has('B')]).toEqual([107, false])
    const orders = [bill('A', 1070, { paidDate: '2026-12-05', credits: [cn('C1', 107)] }), bill('B', 500, { supplier: 'ก' }), bill('X', 500, { supplier: 'ข' })]
    expect(creditPlan(orders).of.get('B').sum).toBe(107)
    expect(payables(orders, '2026-12-29').rows.find(r => r.id === 'B').amt).toBe(393)
    expect(creditPlan(orders.slice(0, 1)).wait).toHaveLength(1)
    expect(creditPlan([orders[0], bill('B', 100)]).wait).toHaveLength(1) // ใบลดหนี้มากกว่าบิล ไม่หักจนติดลบ
  })
  it('จ่ายแล้วหรือได้เงินคืนแล้ว ไม่หักซ้ำ', () => {
    const o = [bill('A', 1070, { paidDate: '2026-12-05', credits: [cn('C1', 107), cn('C2', 50, { backDate: '2026-12-20' })] }), bill('B', 500, { paidDate: '2026-12-15', paidCut: 107, paidCredits: ['C1'] })]
    expect([openCredits(o), creditRows(o)[0].used.id, paidNet(o[1])]).toEqual([[], 'B', 393])
  })
  it('ตรวจก่อนบันทึก', () => {
    const a = bill('A', 1070, { credits: [cn('C1', 1000)] })
    expect(creditProblem(a, { id: 'n', no: 'c-1', date: '2026-12-11', amt: 50 }, [a])).toMatch('เคยลงแล้ว')
    expect(creditProblem(a, { id: 'n', no: 'C9', date: '2026-12-11', amt: 100 }, [a])).toMatch('มากกว่ายอดบิล')
    expect(creditProblem(a, { id: 'n', no: 'C9', date: '2026-11-11', amt: 50 }, [a])).toMatch('ไม่ก่อนวันที่ในบิล')
    expect(creditProblem(a, { id: 'n', no: 'C9', date: '2026-12-11', amt: 50 }, [a])).toBe('')
  })
  it('ภาษีซื้อลดในเดือนที่ได้รับใบ และใบวางบิลหักให้', () => {
    const o = [bill('A', 1070, { billDate: '2026-11-20', credits: [cn('C1', 107)] })]
    const v = vatRows([], o)
    expect([pp30Figures(v, '2026-11').vatAmount, pp30Figures(v, '2026-12').vatAmount]).toEqual([-70, 7])
    const s = checkStatement([{ no: 'A', amt: 1070 }, { no: 'C1', amt: -107 }], o)
    expect([s.pay, s.cut, s.credit.length, s.unknown.length]).toEqual([963, 107, 1, 0])
  })
  it('บัญชีลงตัว: เจ้าหนี้เหลือศูนย์เมื่อจ่ายครบ และยอดค้างตรงกัน', () => {
    const o = [bill('A', 1070, { credits: [cn('C1', 107)] })]
    expect(openBalances({ orders: o }, '2026-12-15').sums['เจ้าหนี้ผู้ขาย']).toBe(963)
    o[0] = { ...o[0], paidDate: '2026-12-20', paidCut: 107, paidCredits: ['C1'] }
    expect(openBalances({ orders: o }, '2026-12-31').sums['เจ้าหนี้ผู้ขาย'] || 0).toBe(0)
    const { docs } = journalOf({}, { ym: '2026-12', today: '2026-12-29', pos: o }), sum = acc => docs.flatMap(d => d.lines).filter(l => l.acc === acc).reduce((a, l) => a + l.dr - l.cr, 0)
    expect([sum('ap'), sum('bank'), sum('goods'), sum('vatin')].map(x => Math.round(x * 100) / 100)).toEqual([0, -963, 900, 63])
  })
  it('คืนอะไหล่ได้เงินคืน ลงใบลดหนี้ในบิลที่มีของชิ้นนั้น แก้ยอดได้ ไม่ซ้ำ', () => {
    const o = [bill('N', 5000, { billDate: '2026-12-05', items: [{ name: 'ยาง' }] }), bill('A', 1070, { items: [{ name: 'ผ้าเบรก หน้า' }] })]
    const r = { id: 'r1', partName: 'ผ้าเบรกหน้า', supplier: 'ก', settledAs: 'credit', settledAmount: 214, settledDate: '2026-12-20', settledNo: 'CN7' }
    const [w] = returnCredit(r, o).writes
    expect([w.po.id, w.credits[0].amt, w.credits[0].vat]).toEqual(['A', 214, true])
    o[1] = { ...o[1], credits: w.credits }
    expect(returnCredit({ ...r, settledAmount: 100 }, o).writes[0].credits.map(c => c.amt)).toEqual([100])
    expect(returnCredit({ ...r, settledAs: 'replace', settledAmount: 0 }, o).writes[0].credits).toEqual([])
    o[1] = { ...o[1], paidDate: '2026-12-21', paidCredits: ['rma-r1'] }
    expect(returnCredit({ ...r, settledAmount: 100 }, o)).toMatchObject({ writes: [], note: expect.stringMatching('ใช้ไปแล้ว') })
    expect(returnCredit(r, []).note).toMatch('ยังไม่มีบิล')
  })
})
