// (v1.0.2778) สถานะใบจองที่เปลี่ยนจากการซิงก์ Sheet → ทำขั้นต่อเหมือนกดเปลี่ยนในแอป
// เดิมซิงก์แล้วเปลี่ยนแค่สถานะ: ส่งมอบแล้วไม่มีนัดโทรหลังส่งมอบ 7/30/180 วัน · ถอนจองแล้วลูกค้าค้าง "จองแล้ว" และไม่มีใครโทรตามกลับ
// ทั้งที่เจ้าของคีย์ Sheet เป็นหลัก ใบส่วนใหญ่จึงเปลี่ยนสถานะทางนี้
import { maybeMarkCustomerDelivered, markCustomerBooked } from './bookingSync.js'
import { scheduleAfterSales, undoDelivery, undoDeliveryPatch, isUndoDelivery } from './afterSales.js'
import { afterWithdraw, WIN_BACK_DAYS } from './bookingWithdraw.js'
import { addDays } from './customerFollowups.js'
import { todayBangkok } from './format.js'
import { reopenPatch } from './paySlips.js'

const RECENT_DAYS = 14
/** ถอนจองไม่เกิน 14 วัน (ไม่มีวันที่ = เพิ่งถอน) → ยังควรโทรตามกลับ · ใบเก่าที่คีย์ย้อนหลังไม่สร้างนัด */
export function recentWithdraw(b, today = todayBangkok()) {
  const d = String(b?.cancelDate || '').slice(0, 10)
  return !/^\d{4}-\d{2}-\d{2}$/.test(d) || addDays(d, RECENT_DAYS) >= today
}

/** ช่องที่ต้องบันทึกเพิ่มพร้อมค่าจาก Sheet (กลับจากส่งมอบแล้ว → ล้างวันส่งมอบที่ผิด ถ้า Sheet ไม่ได้ให้วันใหม่มา) */
export function sheetStatusExtra(existing, patch, today = todayBangkok()) {
  if (!patch?.status) return {}
  // (v1.0.2857) ถอนจองแล้วเปิดกลับ: ล้างเรื่องคืนเงินเก่า ยกเว้นช่องที่ Sheet ส่งค่ามาเอง
  const reopen = Object.fromEntries(Object.entries(reopenPatch(existing, patch.status)).filter(([k]) => !(k in patch)))
  if (!isUndoDelivery(existing?.status, patch.status)) return reopen
  return { ...undoDeliveryPatch(existing, today), ...(patch.actualDeliveryDate ? { actualDeliveryDate: patch.actualDeliveryDate } : {}) }
}

/** เรียกหลังบันทึกใบจองแล้ว — ไม่ throw · คืน { followups, winBack } ไว้สรุปให้คนกดซิงก์ */
export async function afterSheetStatus(existing, patch, today = todayBangkok()) {
  const out = { followups: 0, winBack: 0 }
  const from = existing?.status, to = patch?.status
  if (!to || to === from) return out
  const b = { ...existing, ...patch }
  try {
    if (isUndoDelivery(from, to)) await undoDelivery({ ...b, vin: b.vin || existing.vin }, to)
    if (to === 'ส่งมอบแล้ว') {
      await maybeMarkCustomerDelivered(b)
      out.followups = await scheduleAfterSales(b)
    } else if (to === 'ถอนจอง') {
      if (recentWithdraw(b, today)) out.winBack = (await afterWithdraw(b, b.cancelReason || '')).followup ? 1 : 0
    } else if (from === 'ถอนจอง' && b.customerId) await markCustomerBooked(b.customerId, b.id)
  } catch { /* ขั้นเสริม ไม่ทำให้การซิงก์ล้ม */ }
  return out
}

/** ข้อความท้ายสรุปการซิงก์ */
export function sheetStatusNote({ followups = 0, winBack = 0 } = {}) {
  return `${followups ? ` · สร้างนัดหลังส่งมอบ ${followups} นัด` : ''}${winBack ? ` · นัดโทรตามลูกค้าถอนจอง ${winBack} ราย (ใน ${WIN_BACK_DAYS} วัน)` : ''}`
}
