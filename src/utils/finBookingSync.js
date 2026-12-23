// (v1.0.2781) ฝั่งเว็บของ finBooking.js — เรียกหลังบันทึกผลในใบยื่นไฟแนนซ์สำเร็จ · ไม่ throw
import { listDocs, readDoc, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { todayBangkok } from './format.js'
import { isCancelled } from './bookingStatus.js'
import { twinBooking } from './dupBooking.js'
import { finBookingPlan, finBookingLine, newBookingFinPlan } from './finBooking.js'

/** คืน { line, undo } (undo เก็บไว้ยกเลิกทีหลัง) หรือ null · appOrId = รหัสใบยื่น หรือข้อมูลใบยื่นจำลองจากใบจอง (v1.0.2841) */
export async function syncFinBooking(appOrId, status, c = {}) {
  if (!appOrId || !['approved', 'rejected', 'submitted'].includes(status)) return null
  try {
    const app = typeof appOrId === 'object' ? appOrId : { ...await readDoc('finance_applications', appOrId), id: appOrId }
    if (typeof appOrId !== 'object' && (!app.status || app.deleted)) return null
    const f = companyScopeFilters()
    const [bookings, apps] = await Promise.all([listDocs('bookings', f, 'createdAt', 'desc', 3000), listDocs('finance_applications', f, 'submittedDate', 'desc', 1000).catch(() => [])])
    const plan = finBookingPlan(status, app, { c, bookings, apps, today: todayBangkok() })
    if (!plan) return null
    await updateDocData('bookings', plan.booking.id, { ...plan.patch, __fromSheet: true })
    return { line: finBookingLine(plan), undo: { id: plan.booking.id, patch: plan.patch, before: plan.before } }
  } catch { return null }
}

/** (v1.0.2794) ใบจองเพิ่งสร้าง → ผูกใบยื่นไฟแนนซ์ที่มีอยู่ + เติมผลในใบจอง · คืนช่องที่เติม (หรือ null) */
export async function linkFinToBooking(booking) {
  if (!booking?.id || !(booking.customerId || booking.phone)) return null
  try {
    const seen = new Map()
    const grab = async flt => { try { (await listDocs('finance_applications', [...companyScopeFilters(), flt], 'submittedDate', 'desc', 20)).forEach(a => a?.id && seen.set(a.id, a)) } catch { /* ข้าม */ } }
    if (booking.customerId) await grab(['customerId', '==', booking.customerId])
    if (booking.phone) await grab(['phone', '==', booking.phone])
    const apps = [...seen.values()], gone = new Set()
    for (const id of new Set(apps.map(a => a.bookingId).filter(id => id && id !== booking.id))) { const old = await readDoc('bookings', id).catch(() => undefined); if (old === null || old?.deleted || isCancelled(old)) gone.add(id) }
    const hit = newBookingFinPlan(booking, apps, { today: todayBangkok(), gone })
    if (!hit) return null
    if (hit.plan) await updateDocData('bookings', booking.id, { ...hit.plan.patch, __fromSheet: true })
    if (hit.app.bookingId !== booking.id) await updateDocData('finance_applications', hit.app.id, { bookingId: booking.id }).catch(() => {})
    return hit.plan?.patch || null
  } catch { return null }
}

/** (v1.0.2851) ใบจองตามรหัส · ถูกลบเพราะคีย์ซ้ำ หรือถอนแล้วย้ายเงินไปใบใหม่ → ใบที่ข้อมูลย้ายไปอยู่ */
export async function bookingNow(id) {
  const b = await readDoc('bookings', id)
  if (!b || !b.customerId || !(b.deleted || (b.status === 'ถอนจอง' && b.newBookingNo))) return b ? { ...b, id } : null
  const rows = await listDocs('bookings', [...companyScopeFilters(), ['customerId', '==', b.customerId]], 'createdAt', 'desc', 20).catch(() => [])
  return (b.deleted ? twinBooking({ ...b, id }, rows) : rows.find(x => x.id !== id && !x.deleted && x.bookingNo === b.newBookingNo)) || { ...b, id }
}

/** ย้อนเฉพาะช่องที่ยังเป็นค่าที่ระบบใส่ */
export async function undoFinBooking(u) {
  if (!u?.id || !u.patch) return
  try {
    const cur = await bookingNow(u.id)
    const back = Object.fromEntries(Object.keys(u.patch).filter(k => cur && cur[k] === u.patch[k]).map(k => [k, u.before?.[k] ?? '']))
    if (Object.keys(back).length) await updateDocData('bookings', cur.id, { ...back, __fromSheet: true })
  } catch { /* ข้าม */ }
}
