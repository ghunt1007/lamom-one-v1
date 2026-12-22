// (v1.0.2781) ฝั่งเว็บของ finBooking.js — เรียกหลังบันทึกผลในใบยื่นไฟแนนซ์สำเร็จ · ไม่ throw
import { listDocs, readDoc, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { todayBangkok } from './format.js'
import { finBookingPlan, finBookingLine } from './finBooking.js'

/** คืน { line, undo } (undo เก็บไว้ยกเลิกทีหลัง) หรือ null */
export async function syncFinBooking(appId, status, c = {}) {
  if (!appId || !['approved', 'rejected', 'submitted'].includes(status)) return null
  try {
    const app = await readDoc('finance_applications', appId)
    if (!app || app.deleted) return null
    const f = companyScopeFilters()
    const [bookings, apps] = await Promise.all([listDocs('bookings', f, 'createdAt', 'desc', 3000), listDocs('finance_applications', f, 'submittedDate', 'desc', 1000).catch(() => [])])
    const plan = finBookingPlan(status, { ...app, id: appId }, { c, bookings, apps, today: todayBangkok() })
    if (!plan) return null
    await updateDocData('bookings', plan.booking.id, { ...plan.patch, __fromSheet: true })
    return { line: finBookingLine(plan), undo: { id: plan.booking.id, patch: plan.patch, before: plan.before } }
  } catch { return null }
}

/** ย้อนเฉพาะช่องที่ยังเป็นค่าที่ระบบใส่ */
export async function undoFinBooking(u) {
  if (!u?.id || !u.patch) return
  try {
    const cur = await readDoc('bookings', u.id)
    const back = Object.fromEntries(Object.keys(u.patch).filter(k => cur && cur[k] === u.patch[k]).map(k => [k, u.before?.[k] ?? '']))
    if (Object.keys(back).length) await updateDocData('bookings', u.id, { ...back, __fromSheet: true })
  } catch { /* ข้าม */ }
}
