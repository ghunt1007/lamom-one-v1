import { describe, it, expect } from 'vitest'
import { vatChecks, vatRows, pp30Figures, pnd1Figures, whtFigures } from './taxFigures.js'
import { houseAsk } from './houseAsk.js'
import { whtText } from './buyAsk.js'
import { vatAnswer } from './opsQuestions.js'

const sales = [{ id: 'a', date: '2026-12-05', salePrice: 1070000, cost: 963000, delivered: true }, { id: 'b', date: '2026-12-06', salePrice: 1070000, delivered: false }]
const pos = [{ id: 'p', requestDate: '2026-12-02', status: 'received', cat: 'parts', amount: 10700 }, { id: 'x', requestDate: '2026-12-02', status: 'received', cat: 'parts', amount: 10700, deleted: true },
  { id: 'v', requestDate: '2026-12-02', status: 'received', cat: 'vehicle', amount: 963000 }]
describe('v1.0.3326 ตัวเลขภาษีต่องวด', () => {
  it('ภ.พ.30 = ภาษีขาย − ภาษีซื้อ ไม่นับใบที่ลบ ใบจองที่ยังไม่ส่งมอบ และตรงกับคำตอบ LAMI', () => {
    const f = pp30Figures(vatRows(sales, pos), '2026-12')
    expect(f).toMatchObject({ taxBase: 1000000, vatAmount: 6300, refundable: 0 })
    expect(vatAnswer({ sales, pos, today: '2026-12-29' }).text).toContain('฿6,300')
  })
  it('ซื้อมากกว่าขาย = ขอคืน · ไม่มีข้อมูล = null', () => {
    expect(pp30Figures(vatRows([], pos), '2026-12')).toMatchObject({ vatAmount: -700, refundable: 700 })
    expect(pp30Figures(vatRows(sales, pos), '2026-11')).toBeNull()
  })
  it('ภ.ง.ด.1 นับเฉพาะที่จ่ายแล้ว', () => {
    expect(pnd1Figures([{ base: 30000, deduction: 500, status: 'paid' }, { base: 20000, status: 'pending' }], '2026-12')).toMatchObject({ taxBase: 30000, vatAmount: 500 })
    expect(pnd1Figures([{ base: 1, status: 'pending' }], '2026-12')).toBeNull()
    expect(pnd1Figures(null, '2026-12')).toBeNull()
  })
  it('ภ.ง.ด.3 / 53 แยกตามเลขผู้เสียภาษี', () => {
    const c = [{ paymentDate: '2026-12-03', payeeTaxId: '0105500000001', amountPaid: 1000, taxWithheld: 30 }, { paymentDate: '2026-12-03', payeeTaxId: '1100500000001', amountPaid: 2000, taxWithheld: 60 }]
    expect(whtFigures(c, '2026-12', 'pnd53')).toMatchObject({ taxBase: 1000, vatAmount: 30 })
    expect(whtFigures(c, '2026-12', 'pnd3')).toMatchObject({ taxBase: 2000, vatAmount: 60 })
    expect(whtFigures(c, '2026-11', 'pnd3')).toBeNull()
  })
  it('v1.0.3328 LAMI/ไลน์ตอบ ภ.ง.ด.3 / 53 ข้ามปีถูก', () => {
    expect(houseAsk('ภ.ง.ด.53 เดือนก่อนเท่าไหร่')).toEqual({ kind: 'wht', type: 'pnd53', prev: true })
    expect(houseAsk('ภงด3 เดือนนี้')).toEqual({ kind: 'wht', type: 'pnd3', prev: false })
    expect(houseAsk('ภ.ง.ด.1 เดือนนี้')?.kind).not.toBe('wht')
    const t = whtText([{ paymentDate: '2026-12-03', payeeTaxId: '0105500000001', amountPaid: 1000, taxWithheld: 30 }], { type: 'pnd53', prev: true }, '2027-01-02')
    expect(t).toContain('12/2569'); expect(t).toContain('฿30'); expect(t).toContain('07/01/2570')
    expect(whtText([], { type: 'pnd3' }, '2026-12-29')).toContain('ยังไม่มีหนังสือรับรอง')
  })
})

describe('vatChecks ก่อนยื่น ภ.พ.30', async () => {
  const { vatChecks } = await import('./taxFigures.js')
  const po = (supplier, d, amount = 1070, x = {}) => ({ supplier, amount, status: 'received', cat: 'parts', requestDate: d + 'T03:00:00Z', billAmount: amount, billDate: d, billVat: 'yes', ...x })
  it('รถไม่มีต้นทุน ผู้ขายประจำหายไป และใบซ้ำ', () => {
    const r = vatChecks({ sales: [{ date: '2026-12-04', salePrice: 900000, cost: 0, delivered: true }], pos: [po('ก', '2026-09-02'), po('ก', '2026-10-02'), po('ก', '2026-11-02'), po('ข', '2026-12-02'), po('ข', '2026-12-05')] }, '2026-12')
    expect(r.map(x => x.icon)).toEqual(['🚗', '🔁', '⚠️'])
    expect(r[1].text).toContain('ก')
  })
  it('ข้ามปีนับเดือนก่อนหน้าถูก และครบถ้วนไม่ขึ้นอะไร', () => {
    const all = ['2026-10', '2026-11', '2026-12'].map(m => po('ก', m + '-02'))
    expect(vatChecks({ pos: all }, '2027-01')).toHaveLength(1)
    expect(vatChecks({ pos: [...all, po('ก', '2027-01-02')] }, '2027-01')).toEqual([])
  })
})
describe('ผู้ซื้อในใบกำกับ และเงินจอง', () => {
  it('เช่าซื้อออกให้ไฟแนนซ์ ซื้อสดออกให้ลูกค้า', () => {
    const s = { id: '1', date: '2026-12-02', salePrice: 1070, custName: 'วิชัย', financeCo: 'กสิกร', financeAmount: 800 }
    expect(vatRows([s]).out[0].who).toBe('กสิกร (ผู้เช่าซื้อ วิชัย)'); expect(vatRows([{ ...s, financeCo: 'ซื้อสด', financeAmount: 0 }]).out[0].who).toBe('วิชัย')
    expect(vatRows([{ ...s, salePrice: 1000000 }]).out[0]).toMatchObject({ vat: 65420.56, amount: 934579.44 })
  })
  it('เตือนเงินจองของรถที่ยังไม่ส่งมอบ และรถมือสองที่ยังไม่รวม', () => {
    const c = vatChecks({ all: [{ bookingDate: '2026-12-05', bookingDeposit: 5000 }, { bookingDate: '2026-11-05', bookingDeposit: 5000 }, { bookingDate: '2026-12-01', date: '2026-12-09', delivered: true, bookingDeposit: 9 }], used: [{ status: 'sold', sold: 300000, soldDate: '2026-12-03' }] }, '2026-12').map(x => x.text)
    expect(c[0]).toContain('1 ใบ รวม 5,000'); expect(c[1]).toContain('รถมือสอง 1 คัน')
  })
})
