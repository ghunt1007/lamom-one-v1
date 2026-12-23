// (v1.0.2842) เอกสารมาก่อนใบจอง: เซลส์โยนสลิปเงินจอง/หนังสือผลไฟแนนซ์ก่อนที่ใบจองจะเข้าแอป (รอซิงก์จาก Google Sheet)
// เดิมเก็บไว้ในแฟ้มเฉยๆ พอใบจองเข้ามา ต้องโยนซ้ำเอง → จำไว้ใน savedTo.waitBk แล้วลงใบจองให้ตอนใบจองเข้าแอป
import { listDocs, readDoc, updateDocData } from '../core/db.js'
import { companyScopeFilters } from '../core/companyScope.js'
import { todayBangkok } from './format.js'
import { notifyTeam } from './teamNotify.js'
import { waitingSlips, confirmedSlips, sameSlip } from './paySlips.js'
import { syncFinBooking } from './finBookingSync.js'
import { carryMovedMoney } from './moveMoney.js'

const DAYS = 60
/** เอกสารที่ยังรอใบจอง เก่าก่อน (ฟังก์ชันล้วน) */
export function docsWaiting(docs = [], today = '') {
  const from = new Date(Date.parse(today + 'T00:00:00Z') - DAYS * 864e5).toISOString().slice(0, 10)
  const day = d => String(typeof d.createdAt === 'string' ? d.createdAt : d.createdAt?.toDate?.()?.toISOString?.() || today).slice(0, 10)
  return (docs || []).filter(d => d && !d.deleted && d.status === 'saved' && (d.savedTo?.waitBk?.slip || d.savedTo?.waitBk?.finance) && day(d) >= from)
    .sort((a, b) => day(a).localeCompare(day(b)))
}

/** เรียกหลังใบจองใหม่เข้าแอป · ไม่ throw · คืนจำนวนเอกสารที่ลงให้ */
export async function attachWaitingDocs(booking) {
  if (!booking?.id || !booking.customerId || booking.rightsOnly) return 0
  await carryMovedMoney(booking) // (v1.0.2848)
  let done = 0
  try {
    const today = todayBangkok()
    const docs = docsWaiting(await listDocs('ai_documents', [...companyScopeFilters(), ['savedTo.customerId', '==', booking.customerId]], 'createdAt', 'desc', 50), today)
    if (!docs.length) return 0
    const { slipBookingPlan, slipLine, finPlanFromBooking } = await import('./docReader.js')
    const c = await readDoc('customers', booking.customerId)
    if (!c || c.deleted) return 0
    for (const d of docs) {
      const w = d.savedTo.waitBk, b = { ...booking, ...await readDoc('bookings', booking.id), id: booking.id }, to = { ...d.savedTo, waitBk: null }
      let ok = false
      if (w.slip) {
        if ([...waitingSlips(b), ...confirmedSlips(b)].some(s => sameSlip(s, w.slip))) ok = true // สร้างใบจองจากสลิปนี้เอง
        else {
          const sp = slipBookingPlan(w.slip, c, [b], { today })
          if (sp?.booking) {
            await updateDocData('bookings', b.id, { ...sp.data, __fromSheet: true })
            to.slip = { id: b.id, before: sp.before, slip: sp.data.paymentSlip }
            notifyTeam({ type: 'finance', title: '💸 แจ้งตรวจสอบยอดโอน (เงินจอง/ดาวน์)', body: `${b.custName || ''} ใบจอง ${b.bookingNo || ''} · ${slipLine(w.slip)} — สลิปที่ส่งไว้ก่อนใบจองเข้าแอป กรุณาตรวจสอบยอดเข้า`, link: '/finance/refund', roles: ['finance'] })
            ok = true
          } else ok = !!sp?.verified
        }
      }
      if (w.finance) {
        const fp = finPlanFromBooking(w.finance, c, [b], { today })
        const fb = fp && await syncFinBooking({ ...fp.app, ...fp.data }, fp.data.status, c)
        if (fb) to.finResult = { ...(to.finResult || {}), booking: fb.undo }
        ok = ok || !!fb || b.finStatus === 'ผ่าน'
      }
      if (ok) { await updateDocData('ai_documents', d.id, { savedTo: to }); done++ }
    }
  } catch { /* ไม่ขวางการซิงก์/สร้างใบจอง */ }
  return done
}
