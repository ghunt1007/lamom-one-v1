// นัดติดตาม Lead อัตโนมัติ — เพิ่มลูกค้าใหม่ (Lead/Prospect) แล้วสร้างงานใน collection `followups` ให้ 3 ครั้ง
// วันที่ +1, +3, +7 นับจากวันนี้ (เวลาไทย) ผู้ติดตาม = ผู้ดูแลลูกค้า งานพวกนี้ขึ้นในหน้า Follow-up และในข้อความ
// เตือน 9 โมงเช้าเหมือนงานที่สร้างเอง — ติด autoLead:true ไว้ เพื่อให้การเตือนตอนเช้าข้ามงานของลูกค้าที่จองไปแล้ว
// หรือเสียดีลไปแล้ว (ดู workers/daily-report.js) แก้จำนวนวัน/ข้อความได้ที่ LEAD_FOLLOWUP_PLAN ด้านล่าง
import { createDoc, listDocs, updateDocData } from '../core/db.js'
import { myEffectiveCompanyId, companyScopeFilters } from '../core/companyScope.js'
import { todayBangkok } from './format.js'
import { modelKey } from './orderNeeds.js'
import { linkFinToBooking } from './finBookingSync.js'
import { attachWaitingDocs } from './waitingDocs.js'

export { LEAD_FOLLOWUP_PURPOSE, LEAD_FOLLOWUP_PLAN, addDaysTo, buildLeadFollowups } from './leadFollowupPlan.js'
import { buildLeadFollowups, addDaysTo } from './leadFollowupPlan.js'

// สร้างจริงใน Firestore — ไม่ throw (ถ้าสร้างนัดไม่สำเร็จ ไม่ควรทำให้การบันทึกลูกค้าล้ม) คืนจำนวนที่สร้างได้
export async function scheduleLeadFollowups(customer, customerId) {
  let n = 0
  for (const f of buildLeadFollowups(customer, customerId)) {
    try { await createDoc('followups', { ...f, companyId: customer.companyId ?? myEffectiveCompanyId() }); n++ } catch { /* ข้าม */ }
  }
  return n
}

// (v1.0.2795) รวมนัด "โทรตามลูกค้าถอนจอง" ด้วย — กลับมาจองแล้วไม่ต้องโทรตามกลับอีก
// นัด Lead อัตโนมัติที่ค้างอยู่ของลูกค้ารายนี้ (ปิดเมื่อลูกค้าจองแล้ว/เสียดีล ไม่ให้ค้างในหน้า Follow-up)
export function autoLeadFollowupsToClose(followups, customerId) {
  if (!customerId) return []
  return (followups || []).filter(f => f && !f.deleted && (f.autoLead || f.winBack) && f.status === 'pending' && f.customerId === customerId)
}

// ปิดจริงใน Firestore (status = skipped พร้อมเหตุผล) — ไม่ throw คืนจำนวนที่ปิดได้
export async function closeAutoLeadFollowups(customerId, reason) {
  if (!customerId) return 0
  let rows = []
  try {
    rows = await listDocs('followups', [...companyScopeFilters(), ['dueDate', '>=', addDaysTo(todayBangkok(), -30)]], 'dueDate', 'asc', 2000)
  } catch { return 0 }
  let n = 0
  for (const f of autoLeadFollowupsToClose(rows, customerId)) {
    try { await updateDocData('followups', f.id, { status: 'skipped', result: reason || 'ปิดอัตโนมัติ' }); n++ } catch { /* ข้าม */ }
  }
  return n
}

// (v1.0.1950) ทำใบจองจากใบเสนอราคาแล้ว → ปิดนัด "ติดตามใบเสนอราคา" ที่ค้างของใบนั้น (เดิมค้างถ้าใบเสนอไม่ได้ผูกรหัสลูกค้า)
export const QUOTE_DELETED_RESULT = 'ลบใบเสนอราคาแล้ว' // กู้คืนใบเสนอแล้วเปิดนัดกลับ (trash.js)
export async function closeQuoteFollowupsFor(quotationId, result = 'ลูกค้าจองแล้ว') {
  if (!quotationId) return 0
  let rows = []
  try { rows = await listDocs('followups', [...companyScopeFilters(), ['sourceQuotationId', '==', quotationId]], 'dueDate', 'asc', 20) } catch { return 0 }
  let n = 0
  for (const f of rows.filter(f => f && !f.deleted && f.status === 'pending' && f.sourceQuotationId === quotationId)) {
    try { await updateDocData('followups', f.id, { status: 'done', result }); n++ } catch { /* ข้าม */ }
  }
  return n
}

// (v1.0.1983) เสียดีลในแอป/LAMI → ใบเสนอที่ยังเปิด (ร่าง/ส่งแล้ว/ตกลงแต่ยังไม่จอง) ของลูกค้าคนนี้ = ลูกค้าไม่เอา + ปิดนัดโทรถามผล
// (เหมือน LINE "เสียดีล …" v1.0.1982) · ไม่ throw คืนจำนวนใบที่ปิด
export async function closeQuotesForLostCustomer(c, reason = '') {
  if (!c || !c.id) return 0
  const [{ quoteRejectPatch }, { guessLostReason }] = await Promise.all([import('./quoteQuestions.js'), import('./quoteResultCmd.js')])
  const seen = new Map()
  const grab = async filter => { try { (await listDocs('quotations', [...companyScopeFilters(), filter], 'createdDate', 'desc', 50)).forEach(q => q && q.id && seen.set(q.id, q)) } catch { /* ข้าม */ } }
  await grab(['customerId', '==', c.id])
  if (c.phone) await grab(['phone', '==', c.phone])
  const open = [...seen.values()].filter(q => !q.deleted && !q.bookingId && ['draft', 'sent', 'accepted'].includes(q.status))
  const f = { ...quoteRejectPatch(guessLostReason(reason), String(reason || '').slice(0, 200), todayBangkok()), resultVia: 'lost' }
  let n = 0
  for (const q of open) {
    try { await updateDocData('quotations', q.id, f); n++; await closeQuoteFollowupsFor(q.id, 'ลูกค้าไม่ซื้อ (บันทึกเสียดีล)') } catch { /* ข้าม */ }
  }
  return n
}

// (v1.0.2782) ใบจองใหม่ (คีย์ในแอปโดยไม่ผ่านใบเสนอ / มาจากซิงก์ Sheet / พอร์ทัลดีลเลอร์) → ปิดงานตามลีดที่ค้าง + ผูกใบเสนอราคาที่ลูกค้าคนนี้ถืออยู่
// เดิมทำเฉพาะใบจองที่กดสร้างจากใบเสนอ ใบจากทางอื่นเซลส์ยังโดนเตือนให้ตามใบเสนอของคนที่จองแล้ว
const SETTLE_DAYS = 45
const tel9 = v => { const d = String(v || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
/** เลือกใบเสนอของใบจองนี้: รุ่นเดียวกัน ตกลงแล้วก่อน แล้วใบล่าสุด · อื่นๆ ที่ยังเปิด = ปิดแค่นัดติดตาม */
export function quotesForBooking(booking = {}, quotes = []) {
  const day = String(booking.bookingDate || '').slice(0, 10)
  const open = (quotes || []).filter(q => q && !q.deleted && !q.bookingId && ['draft', 'sent', 'accepted'].includes(q.status)
    && ((booking.customerId && q.customerId === booking.customerId) || (!!tel9(booking.phone) && tel9(q.phone) === tel9(booking.phone)))
    && (!day || !q.createdDate || String(q.createdDate).slice(0, 10) <= addDaysTo(day, 1)))
  const key = modelKey(booking)
  // Sheet เขียนรุ่นรวมรุ่นย่อยได้ ("S07 Max") ใบเสนอแยกสองช่อง
  const same = open.filter(q => key && (modelKey(q) === key || modelKey({ ...q, model: `${q.model || ''} ${q.variant || ''}` }) === key))
    .sort((a, b) => (b.status === 'accepted') - (a.status === 'accepted') || String(b.createdDate || '').localeCompare(String(a.createdDate || '')))
  return { link: same[0] || null, open }
}
/** ไม่ throw · คืนใบเสนอที่ผูก (หรือ null) */
export async function settleAfterBooking(booking, { result = '' } = {}) {
  if (!booking?.id || booking.status === 'ถอนจอง' || booking.status === 'ยกเลิก') return null
  const day = String(booking.bookingDate || '').slice(0, 10), today = todayBangkok()
  if (/^\d{4}-\d{2}-\d{2}$/.test(day) && addDaysTo(day, SETTLE_DAYS) < today) return null // ใบเก่าที่นำเข้าย้อนหลัง
  await linkFinToBooking(booking) // (v1.0.2794)
  await attachWaitingDocs(booking) // (v1.0.2842) สลิป/ผลไฟแนนซ์ที่ส่งมาก่อนใบจองเข้าแอป
  const why = result || `ลูกค้าจองแล้ว${booking.bookingNo ? ` (${booking.bookingNo})` : ''}`
  try {
    if (booking.customerId) await closeAutoLeadFollowups(booking.customerId, 'ปิดอัตโนมัติ: ลูกค้าจองแล้ว')
    if (booking.quotationId) return null
    const seen = new Map()
    const grab = async flt => { try { (await listDocs('quotations', [...companyScopeFilters(), flt], 'createdDate', 'desc', 50)).forEach(q => q?.id && seen.set(q.id, q)) } catch { /* ข้าม */ } }
    if (booking.customerId) await grab(['customerId', '==', booking.customerId])
    if (booking.phone) await grab(['phone', '==', booking.phone])
    const { link, open } = quotesForBooking(booking, [...seen.values()])
    if (link) {
      await updateDocData('quotations', link.id, { status: 'accepted', bookingId: booking.id, ...(link.acceptedAt ? {} : { acceptedAt: new Date().toISOString() }) })
      await updateDocData('bookings', booking.id, { quotationId: link.id, __fromSheet: true })
    }
    for (const q of open) await closeQuoteFollowupsFor(q.id, why)
    return link
  } catch { return null }
}
