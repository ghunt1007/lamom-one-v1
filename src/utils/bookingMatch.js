// ใบจองที่ยังไม่ปิดของลูกค้าคนเดียวกัน — ฟังก์ชันล้วน (ไม่ผูกฐานข้อมูล) ใช้ได้ทั้งเว็บและ LINE
import { isCancelled } from './bookingStatus.js'

const telKey = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
/** รหัสลูกค้าหรือเบอร์ตรงกัน */
export function openBookingOf({ customerId, phone } = {}, bookings, selfId) {
  const t = telKey(phone)
  return (bookings || []).find(b => b && !b.deleted && !isCancelled(b) && b.status !== 'ส่งมอบแล้ว' && b.id !== selfId && ((customerId && b.customerId === customerId) || (t && telKey(b.phone || b.custPhone) === t))) || null
}
