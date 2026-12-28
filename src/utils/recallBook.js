// (v1.0.3304) เรียกคืนรถ: หนึ่งแถวต่อ (รถ, ประกาศ) นับความคืบหน้าจากรถจริงเสมอ ไม่ใช้เลขที่เคยพิมพ์ไว้ในประกาศ · ไฟล์ล้วน
import { isDelivered } from './bookingStatus.js'

export const RECALL_CAR = { pending_contact: ['ยังไม่แจ้ง', 'danger'], contacted: ['แจ้งแล้ว รอนัด', 'warning'], scheduled: ['นัดแล้ว', 'primary'], fixed: ['แก้ไขแล้ว', 'success'], declined: ['ลูกค้าไม่เข้า', 'secondary'] }
export const RECALL_SEV = { critical: ['🔴 วิกฤต', 'danger'], high: ['🟠 สูง', 'warning'], medium: ['🟡 กลาง', 'primary'], low: ['🟢 ต่ำ', 'secondary'] }
const alive = r => (r || []).filter(x => x && !x.deleted), key = s => String(s || '').toLowerCase().replace(/[\s\-_.]/g, ''), vin = s => key(s).toUpperCase(), tel = s => String(s || '').replace(/\D/g, '').slice(-9)
const real = s => { const t = String(s || '').trim(); return t === '-' || t === '—' ? '' : t }

export const isOpenRecall = r => !['closed', 'completed', 'done'].includes(r.status)
export const carStatus = v => (RECALL_CAR[v.vStatus] ? v.vStatus : 'pending_contact')

function sameModel(r, b) {
  const m = key(real(r.model)), brand = key(real(r.brand)), bm = key(b.model), bb = key(b.brand)
  if (!m || !bm || (brand && bb && brand !== bb && !brand.includes(bb) && !bb.includes(brand))) return false
  return bm === m || key(`${b.brand}${b.model}`) === m || m.split(/[,/]/).includes(bm)
}
/** รถที่ร้านส่งมอบไปแล้ว รุ่นตรงกับประกาศ และยังไม่อยู่ในรายชื่อ — รุ่นตรงไม่ได้แปลว่าเข้าข่าย ต้องเทียบเลขตัวถังกับประกาศ */
export function recallMatches(r, cars, bookings) {
  const mine = alive(cars).filter(v => v.recallId === r.id), vins = new Set(mine.map(v => vin(real(v.vin))).filter(Boolean)), ids = new Set(mine.map(v => v.bookingId).filter(Boolean))
  const loose = new Set(mine.filter(v => !real(v.vin)).map(v => `${key(v.owner)}|${tel(v.phone)}`))
  return alive(bookings).filter(b => isDelivered(b) && !b.rightsOnly && sameModel(r, b) && !ids.has(b.id) && !(real(b.vin) && vins.has(vin(b.vin))) && !loose.has(`${key(b.custName)}|${tel(b.phone)}`))
}
export const carFromBooking = (r, b) => ({ recallId: r.id, bookingId: b.id, customerId: b.customerId || '', plate: real(b.whitePlate) || real(b.redPlate), owner: b.custName || '', phone: b.phone || '', vin: b.vin || '', vStatus: 'pending_contact' })

export function recallView(campaigns, cars, bookings, today) {
  return alive(campaigns).map(r => {
    const mine = alive(cars).filter(v => v.recallId === r.id), n = { pending_contact: 0, contacted: 0, scheduled: 0, fixed: 0, declined: 0 }
    for (const v of mine) n[carStatus(v)]++
    const open = isOpenRecall(r), left = mine.length - n.fixed - n.declined
    return { r, cars: mine.sort((a, b) => Object.keys(RECALL_CAR).indexOf(carStatus(a)) - Object.keys(RECALL_CAR).indexOf(carStatus(b)) || String(a.owner).localeCompare(String(b.owner), 'th')), n, open, left, done: mine.length > 0 && !left, late: open && !!r.deadline && r.deadline < today && left > 0, matches: open ? recallMatches(r, cars, bookings) : [] }
  }).sort((a, b) => b.open - a.open || String(a.r.deadline || '9').localeCompare(String(b.r.deadline || '9')))
}
/** รถที่เลยวันนัดแล้วยังไม่ได้บันทึกผล */
export const missedVisit = (v, today) => carStatus(v) === 'scheduled' && !!v.appointDate && v.appointDate < today
