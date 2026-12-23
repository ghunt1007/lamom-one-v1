// ใบจองที่ยังไม่ปิดของลูกค้าคนเดียวกัน — ฟังก์ชันล้วน (ไม่ผูกฐานข้อมูล) ใช้ได้ทั้งเว็บและ LINE
import { isCancelled } from './bookingStatus.js'

const telKey = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
/** รหัสลูกค้าหรือเบอร์ตรงกัน */
export function openBookingsOf({ customerId, phone } = {}, bookings, selfId) {
  const t = telKey(phone)
  return (bookings || []).filter(b => b && !b.deleted && !isCancelled(b) && b.status !== 'ส่งมอบแล้ว' && b.id !== selfId && ((customerId && b.customerId === customerId) || (t && telKey(b.phone || b.custPhone) === t)))
}
export const openBookingOf = (who, bookings, selfId) => openBookingsOf(who, bookings, selfId)[0] || null

const words = v => String(v || '').toLowerCase().replace(/[^a-z0-9ก-๙]+/g, ' ').trim().split(' ').filter(Boolean)
/**
 * (v1.0.2839) ลูกค้าคนเดียวจองหลายคัน → เลือกใบที่รถตรงกับเอกสาร (รุ่น > รุ่นย่อย > สี) · ไม่มีใบไหนตรงกว่า = ใบแรกของลำดับเดิม
 * car = { model, variant, color } หรือข้อความชื่อรถ
 */
export function bestCar(rows, car, sameColor) {
  const list = (rows || []).filter(Boolean)
  if (list.length < 2 || !car) return list[0] || null
  const c = typeof car === 'string' ? { model: car } : car
  const have = new Set(words([c.brand, c.model, c.variant].filter(Boolean).join(' '))), flat = [...have].join('')
  const score = b => {
    const m = words(b.model), v = words(b.variant)
    if (!m.length || !have.size) return 0
    const model = m.every(w => have.has(w)) || (m.join('').length > 2 && flat.includes(m.join('')))
    return (model ? 100 : 0) + (model ? v.filter(w => have.has(w)).length * 10 - v.filter(w => !have.has(w)).length : 0) + (c.color && sameColor?.(b) ? 5 : 0)
  }
  return list.map((b, i) => [score(b), i, b]).sort((x, y) => y[0] - x[0] || x[1] - y[1])[0][2]
}

// (v1.0.2919) เลขใบจองที่อ่านจากกระดาษผิดหลักเดียว อาจไปตรงใบของลูกค้าคนอื่น (เดิมเสนอถอนจอง/ปิดส่งมอบผิดคน)
const nameKey = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, '').toLowerCase()
/** ใบจองนี้เป็นของคนอื่นแน่ๆ (รหัส เบอร์ ชื่อ ไม่ตรงสักอย่าง) · ข้อมูลไม่พอเทียบ = false */
export function bookingOfOther(b, c) {
  if (!b || !c) return false
  const t = telKey(c.phone), bt = telKey(b.phone || b.custPhone), full = nameKey([c.firstName, c.lastName].filter(Boolean).join(' ') || c.name), bn = nameKey(b.custName)
  if ((c.id && b.customerId === c.id) || (t && t === bt)) return false
  if (!full || !bn) return false
  return !(bn.includes(full) || full.includes(bn) || (nameKey(c.firstName).length > 2 && bn.startsWith(nameKey(c.firstName)) && !(t && bt)))
}
/** เลขใบจองไปตรงของคนอื่น แต่ลูกค้าคนนี้มีใบจองของตัวเอง → ไม่ใช้เลขนั้น (ให้หาจากลูกค้าแทน) */
export const trustNo = (hit, c, rows) => hit && bookingOfOther(hit, c) && openBookingsOf({ customerId: c.id, phone: c.phone }, rows).length ? null : hit
export const ownerDiff = (b, c) => bookingOfOther(b, c) ? [{ label: 'ชื่อลูกค้า', paper: [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || '-', app: String(b.custName || '-') }] : []
