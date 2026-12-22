// (v1.0.2812) งานต่อเนื่องหลัง "ลบ" ลูกค้า/ใบจอง — เดิมลบแล้วนัดโทรยังเตือนอยู่ รถค้างเป็นติดจอง ลูกค้าค้างเป็น "จองแล้ว"
// ทุกฟังก์ชันไม่ throw: การลบสำเร็จไปแล้ว ขั้นนี้ช่วยเก็บกวาดเท่าที่ทำได้
import { listDocs, readDoc, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { undoDelivery } from './afterSales.js'
import { vinOwner, releaseSwappedVin } from './bookingSync.js'
import { withdrawCustomerPatch } from './bookingWithdraw.js'
import { isCancelled, isDelivered } from './bookingStatus.js'

export const CUSTOMER_DELETED_RESULT = 'ปิดอัตโนมัติ: ลบลูกค้าออกแล้ว' // กู้คืนลูกค้าแล้วเปิดนัดกลับ (trash.js)
/** ปิดนัดโทรที่ค้างของลูกค้าที่ลบ → จำนวนที่ปิด */
export async function afterCustomerDeleted(c) {
  if (!c?.id) return 0
  let n = 0
  const rows = await listDocs('followups', [...companyScopeFilters(), ['customerId', '==', c.id]], 'dueDate', 'asc', 200).catch(() => [])
  for (const f of rows) {
    if (f.customerId !== c.id || f.deleted || f.status !== 'pending') continue
    try { await updateDocData('followups', f.id, { status: 'skipped', result: CUSTOMER_DELETED_RESULT }); n++ } catch { /* ข้าม */ }
  }
  return n
}

/** ใบจองที่ยังเปิดอยู่ของลูกค้า — เตือนก่อนลบ */
export async function openBookingsOf(c) {
  if (!c?.id) return []
  const rows = await listDocs('bookings', [...companyScopeFilters(), ['customerId', '==', c.id]], 'createdAt', 'desc', 20).catch(() => [])
  return rows.filter(b => b.customerId === c.id && !b.deleted && !isCancelled(b))
}

/** หลังลบใบจอง: คืนรถ · ลูกค้ากลับไปเป็นผู้สนใจ (หรือชี้ใบจองอีกใบ) · ใบเสนอกลับไปรอตาม → { car, customer, quote } */
export async function afterBookingDeleted(b, bookings = []) {
  const out = { car: false, customer: false, quote: false }
  if (!b?.id) return out
  const others = (bookings || []).filter(x => x && x.id !== b.id && !x.deleted)
  // รถคันนี้ยังอยู่ในใบจองอีกใบ (ลบใบที่คีย์ซ้ำ) หรือส่งมอบไปแล้วจริง → ไม่แตะสต็อก
  const shared = isDelivered(b) || (!!b.vin && !!vinOwner(b.vin, others, b.id))
  await undoDelivery(shared ? { ...b, vin: '' } : b, 'ถอนจอง').catch(() => 0)
  if (b.vin && !shared) out.car = await releaseSwappedVin(b.vin, '', others, b.id)
  if (b.customerId) {
    try {
      const c = await readDoc('customers', b.customerId)
      const next = others.find(x => x.customerId === b.customerId && !isCancelled(x))
      const patch = next ? (c && c.bookingId === b.id ? { bookingId: next.id } : null) : withdrawCustomerPatch(c, b.id)
      if (patch) { await updateDocData('customers', b.customerId, patch); out.customer = true }
    } catch { /* ข้าม */ }
  }
  if (b.quotationId) {
    try {
      const q = await readDoc('quotations', b.quotationId)
      if (q && !q.deleted && q.status === 'accepted' && q.bookingId === b.id) { await updateDocData('quotations', q.id || b.quotationId, { status: 'sent', bookingId: null }); out.quote = true }
    } catch { /* ข้าม */ }
  }
  return out
}
