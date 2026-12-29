// (v1.0.3339) แคมเปญที่ลูกค้าต้องรับรถภายในวันสิ้นสุด: คันที่จองไว้แล้วแต่ยังไม่มีวันรับรถ หรือนัดรับหลังแคมเปญหมด → อาจไม่ได้ส่วนลด
import { CUSTOMER_TYPES, matchesCar } from './salesPrograms.js'
import { isOpenBooking } from './bookingStatus.js'

const day = v => { const d = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '' }
const RECEIVE = '(?:รับรถ|ออกรถ|ส่งมอบ|รับมอบ)', WITHIN = '(?:ภายใน|ก่อน|ในช่วง|ไม่เกิน)'
const COND = new RegExp(`${RECEIVE}.{0,25}${WITHIN}|${WITHIN}.{0,25}${RECEIVE}`)
/** ติ๊กไว้ที่แคมเปญ หรือเงื่อนไขเขียนไว้เองว่าต้องรับรถภายในช่วง */
export const mustReceive = p => p?.receiveBy === true || (p?.receiveBy !== false && COND.test(String(p?.conditions || '')))

/** → [{ b, titles, until, left, plan }] ใกล้หมดก่อน · plan = วันนัดรับ (ว่าง = ยังไม่นัด) */
export function promoRisk(programs = [], bookings = [], today = '', { ahead = 14, late = 3 } = {}) {
  const t0 = Date.parse(today), live = programs.map(p => ({ p, to: day(p?.dateTo) })).filter(({ p, to }) => {
    if (!p || p.deleted || p.status === 'draft' || !to || !CUSTOMER_TYPES.includes(p.type) || !mustReceive(p)) return false
    const n = Math.round((Date.parse(to) - t0) / 864e5)
    return n <= ahead && n >= -late
  })
  if (!live.length) return []
  const out = []
  for (const b of bookings) {
    if (!b || b.deleted || !isOpenBooking(b)) continue
    const booked = day(b.bookingDate), plan = day(b.deliveryDate)
    const hit = live.filter(({ p, to }) => booked && (!day(p.dateFrom) || booked >= day(p.dateFrom)) && booked <= to && matchesCar(p, b.brand, b.model) && (!plan || plan > to || plan < today))
    if (!hit.length) continue
    const until = hit.map(h => h.to).sort()[0]
    out.push({ b, titles: hit.map(h => h.p.title), until, left: Math.round((Date.parse(until) - t0) / 864e5), plan })
  }
  return out.sort((a, b) => a.left - b.left || String(a.b.bookingDate).localeCompare(String(b.b.bookingDate)))
}
const dm = d => `${d.slice(8)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}`
export const promoRiskWhy = (r, today) => `${r.left < 0 ? `แคมเปญหมดไปแล้ว ${dm(r.until)}` : r.left === 0 ? 'แคมเปญหมดวันนี้' : `แคมเปญหมด ${dm(r.until)} (อีก ${r.left} วัน)`} · ${!r.plan ? 'ยังไม่ได้นัดรับรถ' : r.plan < today ? `เลยวันนัดรับ ${dm(r.plan)} แล้ว` : `นัดรับ ${dm(r.plan)}`}`
