// (v1.0.3337) เงินแคมเปญที่ค่าย/ไฟแนนซ์ต้องคืนร้าน: ตั้งไว้ที่แคมเปญว่าเบิกคืนได้คันละเท่าไหร่ แล้วไล่ให้ว่าคันไหนยังไม่ได้เงิน
// claimPer = บาทต่อคัน · claimed = { รหัสใบจอง: วันที่ได้เงิน } เก็บในแคมเปญ ไม่แตะใบจอง
// (v1.0.3402) sent = { รหัสใบจอง: วันที่ส่งเบิก } · claimDays = ต้องส่งเบิกภายในกี่วันหลังส่งมอบ (0 = ไม่กำหนด)
import { countedBookings } from './salesPrograms.js'
import { matchBankOption } from './finDocList.js'

const dayOf = b => String(b.actualDeliveryDate || b.cutDate || b.deliveryDate || b.bookingDate || '').slice(0, 10)

// แคมเปญดอกเบี้ย นับเฉพาะคันที่จัดกับไฟแนนซ์เจ้านั้น
const sameCo = (a, b) => !!a && !!b && (String(a).trim() === String(b).trim() || !!matchBankOption(a, [b]) || !!matchBankOption(b, [a]))

/** ข้อความเตือนเรื่องส่งเบิก ('' = ส่งครบแล้ว) */
export const claimWarn = c => [c.late && `เลยกำหนดส่งเบิก ${c.late} คัน`, c.soon && `ต้องส่งเบิกใน 7 วัน ${c.soon} คัน`, c.unsent > (c.late + c.soon) && `ยังไม่ได้ส่งเบิก ${c.unsent - c.late - c.soon} คัน`].filter(Boolean).join(' · ')

/** → { rows: [{ p, wait: [{ b, day, days }], got, amount }], cars, amount, oldest } เฉพาะแคมเปญที่ยังมีคันค้าง ค้างมากสุดก่อน */
export function claimBook(programs = [], bookings = [], today = '') {
  const t0 = Date.parse(today + 'T00:00:00Z')
  const rows = programs.filter(p => p && !p.deleted && p.status !== 'draft' && Number(p.claimPer) > 0).map(p => {
    const cars = countedBookings(p, bookings, { to: today }).filter(b => p.type !== 'finance' || sameCo(p.financeCo, b.financeCo)), done = p.claimed || {}
    const wait = cars.filter(b => !done[b.id]).map(b => { const day = dayOf(b), t = Date.parse(day + 'T00:00:00Z'), days = t ? Math.max(0, Math.floor((t0 - t) / 864e5)) : 0, sent = p.sent?.[b.id] || ''; return { b, day, days, sent, left: !sent && t && Number(p.claimDays) > 0 ? Number(p.claimDays) - days : null } }).sort((a, b) => !!a.sent - !!b.sent || b.days - a.days)
    return { p, wait, got: cars.length - wait.length, amount: wait.length * Number(p.claimPer) }
  }).filter(r => r.wait.length).sort((a, b) => b.amount - a.amount)
  const open = rows.flatMap(r => r.wait.filter(w => !w.sent))
  return { rows, unsent: open.length, soon: open.filter(w => w.left != null && w.left >= 0 && w.left <= 7).length, late: open.filter(w => w.left < 0 && w.left != null).length, cars: rows.reduce((a, r) => a + r.wait.length, 0), amount: rows.reduce((a, r) => a + r.amount, 0), oldest: Math.max(0, ...rows.flatMap(r => r.wait.map(w => w.days))) }
}

/** บรรทัดเช้า: ใกล้หมดเวลาส่งเบิกบอกทุกวัน เลยกำหนดแล้วบอกเฉพาะวันจันทร์ */
export function claimMorningLine(programs, bookings, today) {
  const c = claimBook(programs, bookings, today), monday = new Date(today + 'T00:00:00Z').getUTCDay() === 1
  return c.soon || (c.late && monday) ? `🏭 เงินคืนจากค่าย ${claimWarn({ ...c, unsent: 0 })} ดูที่หน้าแคมเปญ` : ''
}
