import { describe, it, expect } from 'vitest'
import { carCash, cancelledCash } from './carCash.js'
import { moneyRows, balanceAt } from './moneyBook.js'
import { openBalances } from './openBalances.js'
import { finPayWaiting } from './finPayDoc.js'
import { salesRowsFromBookings } from './salesRows.js'

const bk = (id, o = {}) => ({ id, status: 'ส่งมอบแล้ว', bookingDate: '2026-12-01', cutDate: '2026-12-26', actualDeliveryDate: '2026-12-26', price: 1000000, cost: 900000, bookingDeposit: 5000, financeCo: 'กสิกร', financeAmount: 750000, finStatus: 'ผ่าน', ...o })
const cash = l => l.flatMap(b => salesRowsFromBookings([b]).flatMap(carCash)).map(c => [c.date, c.amt])
describe('เงินค่ารถเข้าวันไหนจริง', () => {
  it('ไฟแนนซ์ยังไม่โอน ไม่นับว่าเงินเข้า · โอนแล้วนับวันที่โอน', () => {
    expect(cash([bk('1')])).toEqual([['2026-12-01', 5000], ['2026-12-26', 245000]])
    expect(cash([bk('1', { finPaidAmount: 749000, finPaidDate: '2026-12-28' })])).toEqual([['2026-12-01', 5000], ['2026-12-28', 749000], ['2026-12-26', 245000]])
  })
  it('ซื้อสด รถเก่าก่อนมีช่องไฟแนนซ์โอน และไม่มีเงินจอง ลงรวมวันส่งมอบ', () => {
    expect(cash([bk('1', { financeCo: 'ซื้อสด', finStatus: 'ซื้อสด', financeAmount: 0 })])).toEqual([['2026-12-01', 5000], ['2026-12-26', 995000]])
    expect(cash([bk('1', { cutDate: '2026-11-20', actualDeliveryDate: '2026-11-20', bookingDate: '2026-11-01', bookingDeposit: 0 })])).toEqual([['2026-11-20', 1000000]])
  })
  it('จองวันเดียวกับส่งมอบไม่แยก และยังไม่ส่งมอบมีแค่เงินจอง', () => {
    expect(cash([bk('1', { bookingDate: '2026-12-26', financeCo: 'ซื้อสด', finStatus: 'ซื้อสด' })])).toEqual([['2026-12-26', 1000000]])
    expect(cash([bk('1', { status: 'จอง', cutDate: '', actualDeliveryDate: '' })])).toEqual([['2026-12-01', 5000]])
  })
  it('ถอนจอง: ถืออยู่ คืนแล้ว หักไว้ ย้ายไปใบใหม่', () => {
    const c = o => ({ id: 'c', status: 'ถอนจอง', bookingDate: '2026-12-01', cancelDate: '2026-12-05', bookingDeposit: 5000, ...o }), f = o => cancelledCash([c(o)]).map(x => [x.type, x.date, x.amt])
    expect(f({})).toEqual([['income', '2026-12-01', 5000]])
    expect(f({ refundStatus: 'คืนเงินแล้ว', refundAmount: 4000, refundDeduct: 1000, refundedAt: '2026-12-09' })).toEqual([['income', '2026-12-01', 5000], ['expense', '2026-12-09', 4000]])
    expect(f({ refundStatus: 'ไม่ต้องคืน', refundDeduct: 5000 })).toEqual([['income', '2026-12-01', 5000]])
    expect(f({ refundStatus: 'ไม่ต้องคืน' })).toEqual([]); expect(f({ newBookingNo: 'B2' })).toEqual([])
  })
  it('เงินในบัญชีบวกเงินที่ไฟแนนซ์ค้าง หักเงินลูกค้า ได้กำไรของรถพอดี', () => {
    const l = [bk('1'), bk('2', { status: 'จอง', cutDate: '', actualDeliveryDate: '' }), { id: '3', status: 'ถอนจอง', bookingDate: '2026-12-02', cancelDate: '2026-12-03', bookingDeposit: 3000 }], D = '2026-12-29'
    const have = balanceAt(moneyRows({ sales: salesRowsFromBookings(l), cancelled: l }, D), { startBalance: 0, startDate: '2026-11-01' }, D)
    const owed = finPayWaiting(l, D).reduce((a, x) => a + x.b.financeAmount, 0), s = openBalances({ bookings: l }, D).sums
    expect(owed).toBe(750000)
    expect(have + owed - s['เงินจองรับล่วงหน้า'] - s['เงินจองรอคืนลูกค้า']).toBe(100000)
  })
})
