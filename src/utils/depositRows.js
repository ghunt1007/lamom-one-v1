// (v1.0.3294) เงินจองที่ร้านถืออยู่ มาจากใบจองจริง (เดิมหน้ามัดจำอ่านเฉพาะรายการที่พิมพ์เอง ยอดจึงไม่ตรงกับใบจองและที่ LAMI ตอบ)
import { isDelivered } from './bookingStatus.js'
import { refundStatusOf, refundDue } from './financeQueue.js'

const GONE = /ถอน|ยกเลิก/
const amt = b => Number(b.bookingDeposit) || 0

/** ใบจอง → แถวเงินจอง: held ถืออยู่ · refund รอคืน · applied ส่งมอบแล้ว · refunded คืนแล้ว (ใบที่ไม่มียอดเงินจองไม่ขึ้น) */
export function bookingDeposits(bookings = []) {
  return bookings.filter(b => b && !b.deleted).flatMap(b => {
    const state = GONE.test(b.status || '') ? { รอคืนเงิน: 'refund', คืนเงินแล้ว: 'refunded' }[b.status === 'ถอนจอง' ? refundStatusOf(b) : ''] : isDelivered(b) ? 'applied' : 'held'
    const amount = state === 'refund' || state === 'refunded' ? refundDue(b) : amt(b)
    return state && amount > 0 ? [{ id: 'b:' + b.id, bookingId: b.id, customer: b.custName || '', model: b.model || '', booking: b.bookingNo || '', sales: b.salesName || '', phone: b.phone || '', amount, date: String(b.bookingDate || '').slice(0, 10), state }] : []
  })
}
export const sumState = (rows, ...st) => rows.filter(r => st.includes(r.state)).reduce((s, r) => s + (Number(r.amount) || 0), 0)
