import { describe, it, expect } from 'vitest'
import { commOwed, commReceipt, splitTax, taxDocsWaiting } from './commOwed.js'

const D = 'ส่งมอบแล้ว'
describe('ค่าคอมที่รอรับ', () => {
  it('รวมตามบริษัทและเดือน ไม่เอาที่รับแล้ว ก่อนเริ่มนับ หรือยังไม่ส่งมอบ', () => {
    const g = commOwed({
      bookings: [
        { id: 1, status: D, financeCo: 'กรุงศรี', comFinance: 5000, cutDate: '2026-12-05' },
        { id: 2, status: D, financeCo: 'กรุงศรี', comFinance: 3000, cutDate: '2026-12-10' },
        { id: 3, status: D, financeCo: 'กรุงศรี', comFinance: 3000, cutDate: '2026-12-10', commPaidDate: '2026-12-20' },
        { id: 4, status: D, financeCo: 'กรุงศรี', comFinance: 3000, cutDate: '2026-11-10' },
        { id: 5, status: 'จอง', financeCo: 'กรุงศรี', comFinance: 3000, cutDate: '2026-12-10' },
        { id: 6, status: D, comFinance: 0, cutDate: '2026-12-10' }],
      policies: [{ id: 'p', insurer: 'วิริยะ', commission: 2000, startDate: '2026-12-15', status: 'active' }, { id: 'o', insurer: 'วิริยะ', commission: 1, startDate: '2026-12-16', commPaidDate: '2026-01-10' }, { id: 'x', insurer: 'วิริยะ', commission: 2000, startDate: '2026-12-15', status: 'cancelled' }],
    }, '2026-12-29')
    expect(g.map(x => [x.payer, x.sum, x.days, x.rows.length])).toEqual([['กรุงศรี', 8000, 24, 2], ['วิริยะ', 2001, 14, 2]])
  })
  it('รับไม่ครบ: คันที่เว้นว่างยังค้าง และบอกส่วนต่าง', () => {
    const r = commReceipt([{ id: 1, amt: 5000 }, { id: 2, amt: 3000 }, { id: 3, amt: 1000 }], ['4500', '', '0'])
    expect([r.paid, r.want, r.diff, r.left, r.got.length]).toEqual([4500, 6000, -1500, 1, 2])
  })
  it('แบ่งภาษีรวมกันพอดี และตามใบ 50 ทวิ จนกว่าจะได้', () => {
    const t = splitTax([{ got: 1000 }, { got: 1000 }, { got: 1000 }], 100)
    expect(t.reduce((a, x) => a + x * 100, 0)).toBeCloseTo(10000)
    expect(splitTax([{ got: 0 }], 0)).toEqual([0])
    const w = taxDocsWaiting({ bookings: [{ id: 1, financeCo: 'ก', commPaidDate: '2026-12-20', commWht: 150 }, { id: 2, financeCo: 'ก', commPaidDate: '2026-12-20', commWht: 90 }, { id: 3, financeCo: 'ก', commPaidDate: '2026-12-20', commWht: 90, commWhtDoc: true }] })
    expect(w.map(x => [x.payer, x.tax, x.rows.length])).toEqual([['ก', 240, 2]])
  })
})
