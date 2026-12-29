// (v1.0.3294) เงินจองที่ร้านถืออยู่ มาจากใบจองจริง (เดิมหน้ามัดจำอ่านเฉพาะรายการที่พิมพ์เอง ยอดจึงไม่ตรงกับใบจองและที่ LAMI ตอบ)
import { ymdBangkok } from './format.js'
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

/** (v1.0.3384) มัดจำที่จดในหน้ามัดจำก็เป็นเงินที่รับเข้าลิ้นชักวันนั้น ให้ยอดปิดกะและเงินสดรอฝากครบ · old = ดูอย่างเดียว แก้ที่หน้ามัดจำ */
const WAY = { โอน: 'transfer', เงินสด: 'cash', บัตรเครดิต: 'card' }
export const depositPayments = (rows = []) => rows.filter(d => d && !d.deleted && Number(d.amount) > 0 && /^\d{4}-\d{2}-\d{2}/.test(d.date || '')).map(d => {
  const day = d.date.slice(0, 10), made = String(d.createdAt || '')
  return { id: 'dep:' + d.id, src: 'dep:' + d.id, old: true, page: 'จากหน้ามัดจำ', customer: d.customer || '', phone: d.phone || '', desc: `มัดจำ ${d.model || ''}`.trim(), amount: Number(d.amount), method: WAY[d.method] || 'transfer', time: ymdBangkok(made) === day ? made : `${day}T05:00:00.000Z` }
})
