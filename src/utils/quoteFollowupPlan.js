// (v1.0.1915) ส่วนคำนวณล้วนของนัดโทรถามผลใบเสนอราคา — แยกจาก quoteFollowup.js (ที่ใช้ core/db.js)
// ให้ worker LINE ("ใบเสนอ <ชื่อ> ส่งแล้ว") สร้างนัดแบบเดียวกับปุ่ม 📤 ส่ง LINE ในแอปได้
import { addDaysTo } from './leadFollowupPlan.js'

export const QUOTE_FOLLOWUP_DAYS = 2
const baht = n => '฿' + Math.round(Number(n) || 0).toLocaleString('en-US')

export function buildQuoteFollowup(q, today, money = baht) {
  if (!q?.id || ['sent', 'accepted', 'rejected', 'expired'].includes(q.status)) return null
  const price = Number(q.finalPrice) || 0
  return {
    customerId: q.customerId || '', sourceQuotationId: q.id,
    customerName: q.customerName || 'ลูกค้า', phone: q.phone || '', vehicleModel: q.vehicleLabel || '',
    salesperson: q.salesperson || '', type: 'call', purpose: 'ติดตามใบเสนอราคา',
    note: `ส่งใบเสนอราคาไปแล้ว ${QUOTE_FOLLOWUP_DAYS} วัน${price ? ` (ราคาสุทธิ ${money(price)}${q.monthlyPayment ? `, ผ่อน ${money(q.monthlyPayment)}/เดือน` : ''})` : ''} — โทรถามผล ตอบข้อสงสัย ชวนจอง`,
    dueDate: addDaysTo(today, QUOTE_FOLLOWUP_DAYS), status: 'pending', result: '',
  }
}

// (v1.0.1935) ลูกค้าไม่เอาเพราะ "ยังไม่พร้อมซื้อ" (30 วัน) / "ติดต่อไม่ได้" (3 วัน) → นัดถามใหม่ (ไม่ผูก sourceQuotationId — ใบนั้นปิดแล้ว)
export const REJECT_RECALL_DAYS = { 'ยังไม่พร้อมซื้อ': 30, 'ติดต่อไม่ได้': 3 }
export function buildRejectRecall(q, reason, today) {
  const days = REJECT_RECALL_DAYS[reason]
  if (!q || !days || !today) return null
  return {
    customerId: q.customerId || '', customerName: q.customerName || 'ลูกค้า', phone: q.phone || '', vehicleModel: q.vehicleLabel || '',
    salesperson: q.salesperson || '', type: 'call', purpose: days >= 30 ? 'ถามความพร้อมอีกครั้ง' : 'โทรอีกครั้ง (ติดต่อไม่ได้)',
    note: `ใบเสนอราคาเดิมปิดไป (${reason}) — ${days >= 30 ? 'ถามว่าพร้อมหรือยัง มีโปรใหม่ไหม' : 'ลองโทร/ทัก LINE อีกครั้ง'}`,
    dueDate: addDaysTo(today, days), status: 'pending', result: '',
  }
}
