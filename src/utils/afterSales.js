import { carOf } from './carLabel.js'
// นัดดูแลหลังการขาย — ส่งมอบรถแล้ว (กดเปลี่ยนสถานะ/บันทึกใบจอง/ปฏิทินส่งมอบ) ระบบสร้างนัดใน `followups` ให้ 3 ครั้ง:
// +7 วัน ถามความพึงพอใจ, +30 วัน ขอรีวิว/แนะนำเพื่อน, +180 วัน ชวนเข้าเช็กระยะครั้งแรก — ผู้ติดตาม = เซลส์ในใบจอง
// ใส่ sourceBookingId ไว้ หน้า Follow-up จึงไม่สร้างนัด "หลังส่งมอบรถ" แบบชั่วคราวซ้ำให้อีก และติด afterSalesScheduled
// ที่ใบจอง กันสร้างซ้ำเมื่อแก้ใบจองเดิม ส่งมอบเก่าเกิน 14 วัน (เช่น แก้ข้อมูลย้อนหลัง) จะไม่สร้างนัดย้อนหลังให้
import { createDoc, updateDocData, listDocs, softDelete } from '../core/db.js'
import { myEffectiveCompanyId, companyScopeFilters } from '../core/companyScope.js'
import { todayBangkok, dmy } from './format.js'
import { addDaysTo } from './leadFollowups.js'

export const AFTER_SALES_PLAN = [
  { days: 7, type: 'call', purpose: 'หลังส่งมอบรถ', note: 'โทรถามความพึงพอใจหลังรับรถ 7 วัน การใช้งาน/การชาร์จ มีปัญหาอะไรไหม' },
  { days: 30, type: 'line', purpose: 'ตรวจสอบความพึงพอใจ', note: 'ขอรีวิว/ให้คะแนน และชวนแนะนำเพื่อนที่สนใจรถ' },
  { days: 180, type: 'call', purpose: 'แจ้งบริการถึงกำหนด', note: 'ครบ 6 เดือน ชวนนัดเข้าเช็กระยะครั้งแรกที่ศูนย์บริการ' },
]
const MAX_BACKDATE_DAYS = 14

// (v1.0.1272) เตือนเช็กระยะครั้งแรกในหน้าแจ้งเตือนเช็คระยะ (service_reminders) วันเดียวกับนัดโทร 180 วัน
// ให้ลูกค้ารถใหม่อยู่ในรายการที่สวิตช์ "เตือนรถใกล้ถึงกำหนดเข้าศูนย์ทาง LINE" ใช้ด้วย (สวิตช์ยังปิดไว้ = ไม่มีอะไรส่งถึงลูกค้า)
export function buildFirstServiceReminder(booking, followups) {
  const f = (followups || []).find(x => x.purpose === 'แจ้งบริการถึงกำหนด')
  if (!f) return null
  return {
    customer: f.customerName, phone: f.phone,
    plate: String(booking.whitePlate || booking.plate || booking.redPlate || '').trim(),
    model: f.vehicleModel, type: 'time', detail: 'เช็กระยะครั้งแรก (ครบ 6 เดือนหลังรับรถ)',
    dueDate: f.dueDate, contacted: false, booked: false, contactCount: 0,
    ...(f.customerId ? { customerId: f.customerId } : {}), fromBookingId: booking.id,
  }
}

export function buildAfterSalesFollowups(booking, today = todayBangkok()) {
  if (!booking?.id || booking.afterSalesScheduled || booking.deleted) return []
  const delivered = /^\d{4}-\d{2}-\d{2}/.test(booking.actualDeliveryDate || '') ? booking.actualDeliveryDate.slice(0, 10) : today
  if (delivered > today || addDaysTo(delivered, MAX_BACKDATE_DAYS) < today) return []
  // (v1.0.2954) รู้วันงวดแรกจากสัญญาเช่าซื้อ → เตือนลูกค้าก่อนครบกำหนด 3 วัน
  const first = String(booking.firstDueDate || '').slice(0, 10), warn = /^\d{4}-\d{2}-\d{2}$/.test(first) ? addDaysTo(first, -3) : ''
  const plan = warn > today ? [...AFTER_SALES_PLAN, { due: warn, type: 'line', purpose: 'เตือนงวดแรก', note: `ค่างวดงวดแรกครบกำหนด ${dmy(first)}${Number(booking.monthly) > 0 ? ` (${Number(booking.monthly).toLocaleString('en-US')} บาท)` : ''}${booking.financeCo ? ` กับ ${booking.financeCo}` : ''} — ทักเตือนลูกค้า ถามว่าได้ใบแจ้งยอด/ช่องทางจ่ายแล้วหรือยัง` }] : AFTER_SALES_PLAN
  return plan.map(p => ({
    customerId: booking.customerId || '', sourceBookingId: booking.id,
    customerName: booking.custName || 'ลูกค้า', phone: booking.phone || booking.custPhone || '',
    vehicleModel: carOf(booking),
    salesperson: booking.salesName || '', type: p.type, purpose: p.purpose, note: p.note,
    dueDate: p.due || addDaysTo(delivered, p.days), status: 'pending', result: '', afterSales: true,
  }))
}

// (v1.0.2905) ลูกค้ารับรถแล้ว → นัด "โทรแจ้งผลไฟแนนซ์/นัดเซ็นสัญญา" ที่ค้างอยู่ไม่ต้องทำอีก (เดิมยังขึ้นในงานวันนี้)
export const financeCallsToClose = (followups, customerId) => (followups || []).filter(f => f && !f.deleted && f.status === 'pending' && customerId && f.customerId === customerId && f.finResult)
async function closeFinanceCalls(booking) {
  if (!booking.customerId) return
  const fus = await listDocs('followups', [...companyScopeFilters(), ['customerId', '==', booking.customerId]], 'dueDate', 'desc', 50).catch(() => [])
  for (const f of financeCallsToClose(fus, booking.customerId)) await updateDocData('followups', f.id, { status: 'skipped', result: 'ปิดอัตโนมัติ: ลูกค้ารับรถแล้ว' }).catch(() => {})
}

// ไม่ throw — สร้างนัดไม่สำเร็จต้องไม่ทำให้การส่งมอบล้ม คืนจำนวนนัดที่สร้างได้
export async function scheduleAfterSales(booking) {
  const list = buildAfterSalesFollowups(booking)
  if (!list.length) return 0
  let n = 0
  await closeFinanceCalls(booking)
  for (const f of list) {
    try { await createDoc('followups', { ...f, companyId: booking.companyId ?? myEffectiveCompanyId() }); n++ } catch { /* ข้าม */ }
  }
  const rem = n ? buildFirstServiceReminder(booking, list) : null
  if (rem) { try { await createDoc('service_reminders', rem) } catch { /* ข้าม */ } }
  if (n) {
    try { await updateDocData('bookings', booking.id, { afterSalesScheduled: true }); booking.afterSalesScheduled = true } catch { /* ข้าม */ }
  }
  return n
}

// (v1.0.2762) กด "ส่งมอบแล้ว" ผิดใบแล้วเปลี่ยนกลับ (หรือถอนจองทีหลัง) → ย้อนสิ่งที่ระบบเติมให้ตอนส่งมอบ
// เดิม: นัดโทรถาม "ใช้รถเป็นไงบ้าง" ค้างอยู่ทั้งที่ยังไม่ได้รับรถ · วันส่งมอบผิดค้าง · ส่งมอบจริงแล้วไม่สร้างนัดใหม่
// ล้างวันส่งมอบเฉพาะที่ไม่เกิน 14 วัน (วันเก่ากว่านั้น = ข้อมูลจาก Sheet ไม่แตะ)
export function undoDeliveryPatch(booking, today = todayBangkok()) {
  const d = String(booking?.actualDeliveryDate || '').slice(0, 10)
  const recent = /^\d{4}-\d{2}-\d{2}$/.test(d) && addDaysTo(d, MAX_BACKDATE_DAYS) >= today
  return { ...(recent ? { actualDeliveryDate: '' } : {}), ...(booking?.afterSalesScheduled ? { afterSalesScheduled: false } : {}) }
}
export const isUndoDelivery = (from, to) => from === 'ส่งมอบแล้ว' && !!to && to !== 'ส่งมอบแล้ว'

// เรียกหลังเปลี่ยนสถานะสำเร็จ — ไม่ throw · คืนจำนวนนัดที่เอาออก
export async function undoDelivery(booking, newStatus) {
  if (!booking?.id) return 0
  const cancelled = newStatus === 'ถอนจอง' || newStatus === 'ยกเลิก'
  let n = 0
  const fus = await listDocs('followups', [...companyScopeFilters(), ['sourceBookingId', '==', booking.id]], 'dueDate', 'asc', 50).catch(() => [])
  for (const f of fus) {
    if (f.sourceBookingId !== booking.id || !f.afterSales || f.deleted || f.status !== 'pending') continue
    try { await softDelete('followups', f.id); n++ } catch { /* ข้าม */ }
  }
  const rems = await listDocs('service_reminders', [['fromBookingId', '==', booking.id]], 'dueDate', 'asc', 5).catch(() => [])
  for (const r of rems) if (r.fromBookingId === booking.id && !r.deleted && !r.contacted && !r.booked) await softDelete('service_reminders', r.id).catch(() => {})
  const vin = String(booking.vin || '').trim()
  if (vin) {
    const vs = await listDocs('vehicles', [...companyScopeFilters(), ['vin', '==', vin]], 'arrivedAt', 'desc', 5).catch(() => [])
    for (const v of vs) if (v.vin === vin && !v.deleted && v.status === 'sold') await updateDocData('vehicles', v.id, { status: cancelled ? 'available' : 'reserved' }).catch(() => {})
  }
  if (booking.customerId && !cancelled) await updateDocData('customers', booking.customerId, { stage: 'booking', stageChangedAt: new Date().toISOString() }).catch(() => {})
  return n
}
