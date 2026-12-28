// (v1.0.3292) ค่าเช่ารถรายเดือนของสัญญาเช่า: เดือนไหนถึงกำหนดเก็บ เดือนไหนเก็บแล้ว (เดิมไม่มีที่บันทึกว่าเก็บค่าเช่า)
import { addMonthsYmd } from './nextService.js'
import { daysFromToday } from './format.js'
const n = v => Number(v) || 0

// เดือนที่เหลือนับจากวันสิ้นสุดจริง (ช่อง paid เดิมไม่มีหน้าไหนอัปเดต)
export function leaseLeft(l, today) {
  const [y, m, d] = String(l.endDate || '').slice(0, 10).split('-').map(Number), [ty, tm, td] = today.split('-').map(Number), term = n(l.term)
  if (!y) return term
  return Math.min(term, Math.max(0, (y - ty) * 12 + (m - tm) + (d > td ? 1 : 0)))
}
export const monthlyRent = l => n(l.qty) * n(l.monthlyRate)
export const leaseEnded = (l, today) => !!l.endDate && String(l.endDate).slice(0, 10) <= today
export const rentId = (l, month) => `${l.id}_${month}`

/** ค่าเช่าที่ถึงกำหนด (ล่วงหน้า 7 วัน) และยังเก็บไม่ครบ
 *  สัญญาเก่าไม่เคยบันทึกว่าเดือนก่อนๆ เก็บหรือยัง → เริ่มนับจากเดือนนี้ หรือเดือนแรกที่เคยบันทึก · สัญญาใหม่ (trackRent) นับตั้งแต่เดือนแรก */
export function rentDue(lease, rents = [], today) {
  const start = String(lease.startDate || '').slice(0, 10), amount = monthlyRent(lease)
  if (lease.deleted || !start || !(amount > 0)) return []
  const mine = rents.filter(r => !r.deleted && r.leaseId === lease.id), known = mine.map(r => r.month).sort()[0], now = today.slice(0, 7)
  const from = lease.trackRent ? start.slice(0, 7) : known && known < now ? known : now, out = []
  for (let i = 0; i < 240; i++) {
    const due = addMonthsYmd(start, i), month = due.slice(0, 7)
    if (daysFromToday(due, today) > 7 || (lease.endDate && due >= String(lease.endDate).slice(0, 10))) break
    const got = mine.find(r => r.month === month)
    if (month < from || got?.paidAt) continue
    out.push({ month, due, late: due < today, amount: Math.round((amount - n(got?.paidSoFar)) * 100) / 100, paidSoFar: n(got?.paidSoFar) })
  }
  return out
}
