// (v1.0.3371) เงินค่ารถเข้าร้านวันไหนจริง: เงินจองเข้าวันจอง · ไฟแนนซ์เข้าวันที่โอน · ที่เหลือเข้าวันส่งมอบ
// เดิมลงเต็มราคาวันส่งมอบ ยอดในบัญชีจึงขาดเงินจองที่ถืออยู่ และเกินเงินไฟแนนซ์ที่ยังไม่โอน · ไฟล์ล้วน
import { isCashBooking } from './finance.js'
import { FIN_PAY_SINCE } from './finPayDoc.js'
import { refundStatusOf, refundDue } from './financeQueue.js'

const n = v => Number(v) || 0
const day = v => String(v || '').slice(0, 10)

/** s = แถวจาก salesRowsFromBookings → [{ key, date, amt, what }] */
export function carCash(s) {
  const price = n(s.salePrice), dep = Math.min(n(s.bookingDeposit), price || Infinity), out = []
  const put = (key, date, amt, what) => { if (amt > 0) out.push({ key, date: day(date), amt, what }) }
  if (!s.delivered) { put('D-', s.bookingDate, dep, 'เงินจอง'); return out }
  const sold = day(s.date), book = day(s.bookingDate), early = dep > 0 && !!book && book < sold
  if (early) put('D-', book, dep, 'เงินจอง')
  let rest = price - (early ? dep : 0)
  // ก่อนวันนี้ไม่มีที่ให้ลงว่าไฟแนนซ์โอนแล้ว จึงถือว่าเข้าวันส่งมอบเหมือนเดิม · เกณฑ์เดียวกับรายการที่ไฟแนนซ์ยังไม่โอน
  if (day(s.soldDate || s.date) >= FIN_PAY_SINCE && !isCashBooking(s) && n(s.financeAmount) > 0) {
    rest = Math.max(0, rest - n(s.financeAmount))
    if (n(s.finPaidAmount) > 0) put('F-', s.finPaidDate || sold, n(s.finPaidAmount), 'ไฟแนนซ์โอนค่ารถ')
  }
  put('', sold, rest, rest === price ? 'ขาย' : 'ค่ารถส่วนที่เหลือ')
  return out
}

/** ใบที่ถอนจอง: เงินจองที่ยังถืออยู่ คืนไปแล้ว หรือหักไว้ · ย้ายเงินไปใบใหม่ไม่นับ เพราะใบใหม่มียอดเงินจองของตัวเอง
 *  → [{ id, type, date, amt, what, b }] */
export function cancelledCash(bookings = []) {
  const out = []
  for (const b of bookings || []) {
    if (!b || b.deleted || b.status !== 'ถอนจอง' || b.rightsOnly || b.newBookingNo) continue
    const st = refundStatusOf(b), kept = n(b.refundDeduct), due = st === 'ไม่ต้องคืน' ? 0 : refundDue(b), date = day(b.bookingDate)
    if (!date || !(due + kept > 0)) continue
    out.push({ id: 'D-' + b.id, type: 'income', date, amt: due + kept, what: 'เงินจอง', b })
    if (st === 'คืนเงินแล้ว' && due > 0) out.push({ id: 'R-' + b.id, type: 'expense', date: day(b.refundedAt || b.cancelDate) || date, amt: due, what: 'คืนเงินจอง', b })
  }
  return out
}
