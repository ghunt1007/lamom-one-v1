// (v1.0.2780) 📦 ใบส่งมอบที่ลูกค้าเซ็น → ปุ่ม "ปิดส่งมอบในแอป" เติมวันรับรถจริง + เลขตัวถังที่ใบจองยังไม่มี
import { vinK, vinOdd, VIN_ODD_TEXT } from './vin.js'
import { dmy } from './format.js'
export const DELIVERY_PREFILL_KEY = 'lamom_delivery_prefill'
const DAY = /^\d{4}-\d{2}-\d{2}$/

/** ข้อมูลที่ส่งข้ามไปหน้าใบจอง (วันในอนาคต/อ่านไม่ออก = ใช้วันนี้ตามปกติ) */
export function deliveryPrefill(dv = {}, booking = {}, today = '') {
  const date = DAY.test(String(dv?.date || '')) && (!today || dv.date <= today) ? dv.date : ''
  const vin = vinK(dv?.vin)
  return { id: booking?.id || '', date, vin: vin.length >= 11 && vin.length <= 17 ? vin : '' }
}

/** ช่องที่จะบันทึกพร้อมสถานะ — เติมเฉพาะที่ว่าง · owner = ใบจองอื่นที่ใช้เลขถังนี้อยู่ (ไม่เติม) */
export function deliveryExtra(pre, booking = {}, owner = null, known = []) {
  if (!pre || pre.id !== booking?.id) return {}
  const out = {}
  if (pre.date && !DAY.test(String(booking.actualDeliveryDate || '').slice(0, 10))) out.actualDeliveryDate = pre.date
  if (pre.vin && !vinK(booking.vin) && !owner && !vinOdd(pre.vin, known)) out.vin = pre.vin
  return out
}

export function deliveryDocConfirm(booking = {}, extra = {}, pre = null, owner = null) {
  return [`${booking.custName || ''} · ${booking.bookingNo || ''}`, `วันรับรถจริง ${dmy(extra.actualDeliveryDate || booking.actualDeliveryDate) || 'วันนี้'}`,
    extra.vin && `เลขตัวถัง ${extra.vin}`, owner && pre?.vin && !vinK(booking.vin) && `⚠️ เลขตัวถัง ${pre.vin} อยู่ในใบจอง ${owner.bookingNo || '-'} ของ ${owner.custName || '-'} แล้ว — จะไม่ใส่ให้`,
    !owner && pre?.vin && !vinK(booking.vin) && !extra.vin && `⚠️ ${pre.vin} ${VIN_ODD_TEXT}`].filter(Boolean)
}
