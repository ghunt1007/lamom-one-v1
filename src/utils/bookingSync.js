// ซิงก์ข้อมูลที่ผูกกับใบจองเมื่อสถานะเปลี่ยน — ใช้ทั้งหน้าใบจอง (Bookings.js) และปฏิทินส่งมอบ (DeliveryCalendar.js)
import { uniqueByPhone } from './customerPick.js'
import { unlostPatch } from './reviveCustomer.js'
import { listAllDocs, listDocs, updateDocData, readDoc } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'

// ── เมื่อใบจองถูกอัปเดตสถานะเป็น "ส่งมอบแล้ว" และมี customerId เชื่อมอยู่ → อัปเดตลูกค้าเป็น stage 'delivered' ──
export async function maybeMarkCustomerDelivered(booking) {
  if (!booking?.customerId) return
  try {
    const c = await readDoc('customers', booking.customerId).catch(() => null)
    await updateDocData('customers', booking.customerId, { stage: 'delivered', stageChangedAt: new Date().toISOString(), ...unlostPatch(c) })
  } catch { /* ไม่กระทบการบันทึกใบจองหลัก ถ้าอัปเดตลูกค้าไม่สำเร็จ */ }
}

// (v1.0.543) เชื่อมใบจอง ↔ สต็อกรถด้วย VIN — เดิมส่งมอบรถในใบจองแล้ว รถคันเดียวกันในหน้าสต็อกยังเป็น "พร้อมขาย"
// อยู่ ตัวเลขสต็อกบน Dashboard/หน้าสต็อก/อายุสต็อก จึงไม่ตรงกับยอดขายจริง: ส่งมอบแล้ว → ขายแล้ว, ใบจองที่ยังเดินอยู่ →
// จองแล้ว (เฉพาะคันที่ยังพร้อมขาย), ถอนจอง → กลับเป็นพร้อมขาย (เฉพาะคันที่ค้างสถานะจองแล้ว)
export function stockStatusForBooking(bookingStatus, vehicleStatus) {
  if (bookingStatus === 'ส่งมอบแล้ว') return vehicleStatus === 'sold' ? null : 'sold'
  // (v1.0.911) 'ยกเลิก' เดิมตกไปบรรทัดล่าง = จองรถคันว่างค้างไว้ ทั้งที่ใบจองยกเลิกแล้ว
  if (bookingStatus === 'ถอนจอง' || bookingStatus === 'ยกเลิก') return vehicleStatus === 'reserved' ? 'available' : null
  return vehicleStatus === 'available' ? 'reserved' : null
}
// (v1.0.2770) รถคันเดียวมีหลายใบจองได้ (ลูกค้าเดิมถอน แล้วยกให้คนใหม่) → ยึดใบเดียวต่อคัน: ส่งมอบแล้ว > ยังจองอยู่ > ถอนจอง
// เดิมทำทีละใบ ถ้าใบที่ถอนอยู่ท้ายรายการ รถกลับเป็น "พร้อมขาย" ทั้งที่ลูกค้าคนใหม่จองอยู่
const rank = b => (b.status === 'ส่งมอบแล้ว' ? 2 : b.status === 'ถอนจอง' || b.status === 'ยกเลิก' ? 0 : 1)
export function onePerVin(list) {
  const by = new Map()
  for (const b of list || []) {
    const k = String(b?.vin || '').trim().toUpperCase()
    if (k && !b.deleted && (!by.has(k) || rank(b) > rank(by.get(k)))) by.set(k, b)
  }
  return [...by.values()]
}

/** others = ใบจองทั้งหมดที่หน้านั้นมี — ใช้ดูว่ารถคันนี้ยังมีลูกค้าคนอื่นจองอยู่ไหม */
export async function syncStockForBookings(list, vehiclesCache, others = []) {
  const vins = new Set((list || []).map(b => String(b?.vin || '').trim().toUpperCase()).filter(Boolean))
  const ids = new Set((list || []).map(b => b?.id).filter(Boolean))
  const withVin = onePerVin([...(list || []), ...others.filter(b => b && !ids.has(b.id))]).filter(b => vins.has(String(b.vin).trim().toUpperCase()))
  if (!withVin.length) return 0
  let vehicles = vehiclesCache
  if (!vehicles) { try { vehicles = (await listAllDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 500)).filter(v => !v.deleted) } catch { return 0 } }
  const byVin = new Map(vehicles.filter(v => v.vin).map(v => [String(v.vin).trim().toUpperCase(), v]))
  let n = 0
  for (const b of withVin) {
    const v = byVin.get(String(b.vin).trim().toUpperCase())
    const next = v && stockStatusForBooking(b.status, v.status)
    if (!next) continue
    try { await updateDocData('vehicles', v.id, { status: next }); v.status = next; n++ } catch { /* ไม่กระทบการบันทึกใบจอง */ }
  }
  return n
}

// สถานะลูกค้าที่ควรเป็นหลังบันทึกใบจอง — null = ไม่ต้องแตะ
// (v1.0.911) เดิมทุกครั้งที่กดบันทึกแก้ใบจอง (แม้ไม่ได้เปลี่ยนสถานะ หรือเป็นใบที่ถอนจองแล้ว) ลูกค้าจะถูกตั้งกลับเป็น
// 'booking' และรีเซ็ตวันที่เปลี่ยนสถานะ ทำให้ลูกค้าที่ส่งมอบแล้ว/ถอนจองแล้วกลับไปโผล่เป็น "จองอยู่"
export function customerStageAfterSave(newStatus, prevStatus, isNew) {
  if (newStatus === 'ส่งมอบแล้ว') return (isNew || prevStatus !== 'ส่งมอบแล้ว') ? 'delivered' : null
  if (newStatus === 'ถอนจอง' || newStatus === 'ยกเลิก') return null
  if (isNew || prevStatus === 'ถอนจอง' || prevStatus === 'ยกเลิก') return 'booking'
  return null
}

const vinKey = v => String(v || '').trim().toUpperCase()
const holds = b => b && !b.deleted && b.status !== 'ถอนจอง' && b.status !== 'ยกเลิก'

/** (v1.0.2769) ใบจองอื่นที่ยังใช้เลขถังนี้อยู่ (ไม่นับที่ถอนจอง/ลบ) — กันให้รถคันเดียวกับลูกค้าสองคน */
export function vinOwner(vin, bookings, selfId) {
  const k = vinKey(vin)
  return k ? (bookings || []).find(b => holds(b) && b.id !== selfId && vinKey(b.vin) === k) || null : null
}

/** (v1.0.2769) เปลี่ยนคันในใบจอง → คันเดิมกลับเป็นพร้อมขาย (เดิมค้าง "จองแล้ว" ตลอดไป) · คืน true ถ้าปล่อยแล้ว */
export async function releaseSwappedVin(oldVin, newVin, bookings, selfId) {
  const k = vinKey(oldVin)
  if (!k || k === vinKey(newVin) || vinOwner(k, bookings, selfId)) return false
  try {
    const v = (await listAllDocs('vehicles', companyScopeFilters(), 'arrivedAt', 'desc', 500)).find(x => !x.deleted && vinKey(x.vin) === k)
    if (v?.status !== 'reserved') return false
    await updateDocData('vehicles', v.id, { status: 'available' })
    return true
  } catch { return false }
}

export { unlostPatch }

/** (v1.0.2802) เบอร์ตรงกับลูกค้าในระบบคนเดียว → id ของคนนั้น (นัดขึ้นในแฟ้มลูกค้า) · ไม่ throw */
export async function customerIdByPhone(phone) {
  if (String(phone || '').replace(/\D/g, '').length < 9) return ''
  try { return uniqueByPhone(await listDocs('customers', companyScopeFilters(), 'createdAt', 'desc', 3000), phone)?.id || '' } catch { return '' }
}

/** (v1.0.2797) ออกใบเสนอราคา/นัดทดลองขับให้ลูกค้าที่เคยเสียดีล = กลับมาสนใจแล้ว → เอากลับเข้ารายชื่อ
 *  เดิมยังเป็น "เสียดีล" รายงาน 09:00 จึงไม่เตือนให้ตามใบเสนอใบใหม่ · ไม่ throw · คืน true ถ้าเอากลับมา */
export async function reviveIfLost(customerId) {
  if (!customerId) return false
  try {
    const p = unlostPatch(await readDoc('customers', customerId))
    if (!p.revivedAt) return false
    await updateDocData('customers', customerId, p)
    return true
  } catch { return false }
}

/** ลูกค้าจองแล้ว: ย้ายขั้น + ผูกใบจอง + ล้างเสียดีล · คืน patch ที่บันทึก (null = บันทึกไม่ได้ ไม่กระทบใบจอง) */
export async function markCustomerBooked(customerId, bookingId) {
  if (!customerId) return null
  const c = await readDoc('customers', customerId).catch(() => null)
  const now = new Date().toISOString()
  const patch = { stage: 'booking', stageChangedAt: now, bookingId, ...unlostPatch(c, now) }
  try { await updateDocData('customers', customerId, patch); return patch } catch { return null }
}

export { openBookingOf } from './bookingMatch.js'
export const openBookingAsk = (b, esc) => ({ title: '⚠️ ลูกค้าคนนี้มีใบจองอยู่แล้ว', message: `ใบจอง <b>${esc(b.bookingNo || '-')}</b> ${esc([b.brand, b.model].filter(Boolean).join(' ') || '')} (${esc(b.status || '-')})<br>สร้างอีกใบ = ลูกค้าจอง 2 คัน ใช่หรือไม่?`, confirmText: 'สร้างอีกใบ' })
