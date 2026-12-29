// (v1.0.3337) เงินแคมเปญที่ค่าย/ไฟแนนซ์ต้องคืนร้าน: ตั้งไว้ที่แคมเปญว่าเบิกคืนได้คันละเท่าไหร่ แล้วไล่ให้ว่าคันไหนยังไม่ได้เงิน
// claimPer = บาทต่อคัน · claimed = { รหัสใบจอง: วันที่ได้เงิน } เก็บในแคมเปญ ไม่แตะใบจอง
import { countedBookings } from './salesPrograms.js'
import { matchBankOption } from './finDocList.js'

const dayOf = b => String(b.actualDeliveryDate || b.cutDate || b.deliveryDate || b.bookingDate || '').slice(0, 10)

// แคมเปญดอกเบี้ย นับเฉพาะคันที่จัดกับไฟแนนซ์เจ้านั้น
const sameCo = (a, b) => !!a && !!b && (String(a).trim() === String(b).trim() || !!matchBankOption(a, [b]) || !!matchBankOption(b, [a]))

/** → { rows: [{ p, wait: [{ b, day, days }], got, amount }], cars, amount, oldest } เฉพาะแคมเปญที่ยังมีคันค้าง ค้างมากสุดก่อน */
export function claimBook(programs = [], bookings = [], today = '') {
  const t0 = Date.parse(today + 'T00:00:00Z')
  const rows = programs.filter(p => p && !p.deleted && p.status !== 'draft' && Number(p.claimPer) > 0).map(p => {
    const cars = countedBookings(p, bookings, { to: today }).filter(b => p.type !== 'finance' || sameCo(p.financeCo, b.financeCo)), done = p.claimed || {}
    const wait = cars.filter(b => !done[b.id]).map(b => { const day = dayOf(b), t = Date.parse(day + 'T00:00:00Z'); return { b, day, days: t ? Math.max(0, Math.floor((t0 - t) / 864e5)) : 0 } }).sort((a, b) => b.days - a.days)
    return { p, wait, got: cars.length - wait.length, amount: wait.length * Number(p.claimPer) }
  }).filter(r => r.wait.length).sort((a, b) => b.amount - a.amount)
  return { rows, cars: rows.reduce((a, r) => a + r.wait.length, 0), amount: rows.reduce((a, r) => a + r.amount, 0), oldest: Math.max(0, ...rows.map(r => r.wait[0].days)) }
}
