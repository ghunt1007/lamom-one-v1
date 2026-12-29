// (v1.0.3359) คนเดินเข้าร้านกลายเป็นใบจองกี่คน: เทียบกับใบจองจริงด้วยเบอร์หรือรหัสลูกค้า
// เดิม "อัตราจอง" นับคนที่แค่ทดลองขับเป็นการจอง และไม่รู้ว่าใครกลับมาจองทีหลัง · ไฟล์ล้วน
import { phoneKey } from './phoneKey.js'
import { ymdBangkok, toDate } from './format.js'

const who = r => (r.customerId ? 'c:' + r.customerId : '') || (phoneKey(r.phone).length >= 9 ? 'p:' + phoneKey(r.phone) : '')
const pct = (a, b) => b ? Math.round(a / b * 100) : null
const live = l => (l || []).filter(r => r && !r.deleted)

/** วันที่จองครั้งแรกหลังเดินเข้ามา · '' = ยังไม่จอง */
export function bookedAfter(w, bookings) {
  const day = ymdBangkok(w.visitTime), p = phoneKey(w.phone)
  const hit = live(bookings).filter(b => !b.rightsOnly && String(b.bookingDate || '') >= day && ((w.customerId && b.customerId === w.customerId) || (p.length >= 9 && phoneKey(b.phone || b.custPhone) === p))).map(b => String(b.bookingDate).slice(0, 10)).sort()
  return hit[0] || (w.outcome === 'book' ? day : '')
}

/** สรุปของเดือน ym · คนเดียวมาหลายครั้งนับเป็นคนเดียว · bookings = null คืออ่านใบจองไม่ได้ จึงไม่บอกจำนวนจอง */
export function visitStats(walkins, bookings, ym) {
  const rows = live(walkins).filter(w => String(ymdBangkok(w.visitTime) || '').startsWith(ym)), people = {}
  rows.forEach((w, i) => { (people[who(w) || 'x' + (w.id || i)] ||= []).push(w) })
  const list = Object.values(people).map(v => { v.sort((a, b) => String(a.visitTime).localeCompare(String(b.visitTime))); return { visits: v, staff: v[v.length - 1].staff || 'ยังไม่ระบุ', td: v.some(w => w.outcome === 'test_drive'), quote: v.some(w => w.outcome === 'quotation'), booked: bookings ? v.map(w => bookedAfter(w, bookings)).filter(Boolean).sort()[0] || '' : '', noPhone: !v.some(who) } })
  const sum = l => ({ people: l.length, td: l.filter(p => p.td).length, quote: l.filter(p => p.quote).length, booked: bookings ? l.filter(p => p.booked).length : null, rate: bookings ? pct(l.filter(p => p.booked).length, l.length) : null })
  const by = {}
  for (const p of list) (by[p.staff] ||= []).push(p)
  const hours = new Array(24).fill(0)
  for (const w of rows) { const d = toDate(w.visitTime); if (d) hours[(d.getUTCHours() + 7) % 24]++ }
  return { ...sum(list), visits: rows.length, again: list.filter(p => p.visits.length > 1).length, noPhone: list.filter(p => p.noPhone).length, hours, staff: Object.entries(by).map(([name, l]) => ({ name, ...sum(l) })).sort((a, b) => b.people - a.people) }
}

/** มาตามนัดกี่เปอร์เซ็นต์ นับเฉพาะนัดที่ถึงวันแล้วและลงผลแล้ว · นัดที่เลยวันแต่ไม่ลงผล บอกแยก */
export function showStats(appts, ym, today) {
  const rows = live(appts).filter(a => String(a.date || '').startsWith(ym) && a.date <= today && a.status !== 'cancelled')
  const came = a => ['arrived', 'done'].includes(a.status), miss = a => a.status === 'noshow', sum = l => { const c = l.filter(came).length, m = l.filter(miss).length; return { came: c, miss: m, rate: pct(c, c + m) } }
  const by = {}
  for (const a of rows) if (came(a) || miss(a)) (by[a.salesperson || 'ยังไม่ระบุ'] ||= []).push(a)
  return { ...sum(rows), open: rows.filter(a => !came(a) && !miss(a) && a.date < today).length, staff: Object.entries(by).map(([name, l]) => ({ name, ...sum(l) })).sort((a, b) => (b.came + b.miss) - (a.came + a.miss)) }
}
