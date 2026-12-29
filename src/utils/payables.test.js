import { describe, it, expect } from 'vitest'
import { paidText, billIssues, payables, dueFrom, partsBills, billsMorningLine } from './payables.js'
import { vatRows, vatChecks } from './taxFigures.js'
import { cashAhead } from './cashAhead.js'
const T = '2026-12-29', po = o => ({ id: 'a', supplier: 'บริษัท ฟิล์มดี จำกัด', title: 'ฟิล์ม', amount: 10700, status: 'received', cat: 'supplies', requestDate: '2026-11-20T03:00:00Z', ...o })
it('บิลไม่ตรงใบสั่งซื้อ ยังไม่รับของ หรือเลขบิลซ้ำของผู้ขายเดิม ต้องบอก', () => {
  expect(billIssues(po(), { billNo: 'A-1', billAmount: 10700.5 })).toEqual([])
  expect(billIssues(po({ status: 'ordered' }), { billNo: 'A-1', billAmount: 11700 })).toEqual(['ยอดบิลมากกว่าที่สั่งซื้อไว้ 1,000 บาท', 'ยังไม่ได้กดรับของ'])
  expect(billIssues(po(), { billNo: 'iv 001', billAmount: 10700 }, [po({ id: 'b', supplier: 'ฟิล์มดี', billNo: 'IV-001', billAmount: 5 })])[0]).toContain('เคยลงแล้ว')
  expect(billIssues(po(), { billNo: 'iv001', billAmount: 10700 }, [po({ id: 'b', supplier: 'ร้านอื่น', billNo: 'IV-001', billAmount: 5 })])).toEqual([])
})
it('แยกเลยกำหนด ใกล้ถึง จ่ายแล้ว และรับของแล้วไม่มีบิล', () => {
  const p = payables([po({ id: '1', billAmount: 100, dueDate: '2026-12-20' }), po({ id: '2', billAmount: 200, dueDate: '2027-01-02' }), po({ id: '3', billAmount: 400, dueDate: '2026-12-01', paidDate: '2026-12-01' }), po({ id: '4' }), po({ id: '5', billAmount: 9, status: 'cancelled' })], T)
  expect([p.sum, p.lateSum, p.soonSum, p.noBill.map(x => x.id), p.late[0].days]).toEqual([300, 100, 200, ['4'], -9])
  expect(dueFrom('2026-12-15', '30 วัน')).toBe('2027-01-14'); expect(dueFrom('2026-12-15', '')).toBe('2026-12-15')
})
it('บรรทัดเช้า: เฉพาะที่เลยหรือครบใน 3 วัน', async () => {
  const { billsMorningLine } = await import('./payables.js')
  expect(billsMorningLine([po({ id: '1', billAmount: 1500, dueDate: '2026-12-27' }), po({ id: '2', billAmount: 9, dueDate: '2027-01-20' })], T)).toBe('🧾 บิลผู้ขายต้องจ่าย 1 ใบ 1,500 บาท: บริษัท ฟิล์มดี จำกัด (เลยกำหนด 2 วัน)')
  expect(billsMorningLine([po()], T)).toBe('')
})
it('ภาษีซื้อใช้วันที่และยอดในบิล ใบที่ไม่มีใบกำกับไม่นับ', () => {
  const r = l => vatRows([], l).inp
  expect(r([po({ billDate: '2026-12-05', billAmount: 21400, billVat: 'yes' })])[0]).toMatchObject({ date: '2026-12-05', vat: 1400 })
  expect(r([po({ billDate: '2026-12-05', billAmount: 21400, billVat: 'no' })])).toEqual([])
  expect(r([po()])[0]).toMatchObject({ date: '2026-11-20', vat: 700 })
  expect(vatChecks({ pos: [po({ requestDate: '2026-12-02T03:00:00Z' })] }, '2026-12').some(x => /ยังไม่ลงบิล 1 ใบ/.test(x.text))).toBe(true)
})
it('บิลที่ต้องจ่ายขึ้นในเงินข้างหน้า ที่เลยกำหนดนับวันนี้', () => {
  const a = cashAhead({}, { today: T, days: 30, balance: 1000, bills: [{ who: 'ก', no: 'IV1', due: '2026-12-01', amt: 300 }, { who: 'ข', no: '', due: '2027-06-01', amt: 9 }] })
  expect(a.rows).toMatchObject([{ date: T, amt: 300, after: 700 }])
})
describe('บิลใบสั่งอะไหล่ (v1.0.3337)', () => {
  it('รวมเฉพาะใบที่ลงบิล และบิลบวกภาษี 7% ไม่ถือว่าต่าง', () => {
    const rows = partsBills([{ id: 'a', poNo: 'PO-1', supplier: 'ร้าน', status: 'received', createdDate: '2026-12-01', total: 1000, billNo: '1', billAmount: 1070, dueDate: '2026-12-20' }, { id: 'b', status: 'received', total: 5 }])
    expect(rows).toHaveLength(1); expect(rows[0]).toMatchObject({ _col: 'parts_orders', amount: 1000, cat: 'parts', requestDate: '2026-12-01' })
    expect(billIssues(rows[0], rows[0], rows)).toEqual([])
    expect(payables(rows, '2026-12-29')).toMatchObject({ sum: 1070, lateSum: 1070 })
  })
})

describe('เช็คที่ออกให้ผู้ขาย', () => {
  it('ข้อความตามวันที่บนเช็ค', () => {
    const o = { paidDate: '2027-01-15', paidCheque: { no: '55' } }
    expect(paidText(o, '2026-12-29')).toBe('เช็ค 55 เงินจะออก 2027-01-15'); expect(paidText(o, '2027-01-15')).toContain('ลงวันที่'); expect(paidText({ paidDate: '2026-12-01' }, '2026-12-29')).toBe('จ่ายแล้ว 2026-12-01')
  })
})

it('ข้อความเช้า: เช็คที่ออกไว้ เงินจะออกใน 3 วัน', () => {
  const po = d => [{ supplier: 'บี', status: 'paid', billNo: '1', billAmount: 900, paidCut: 100, paidCheque: { no: '2' }, paidDate: d }]
  expect(billsMorningLine(po('2026-12-31'), '2026-12-29')).toContain('1 ใบ 800 บาท')
  expect(billsMorningLine(po('2027-01-15'), '2026-12-29')).toBe('')
  expect(billsMorningLine(po('2026-12-20'), '2026-12-29')).toBe('')
})
