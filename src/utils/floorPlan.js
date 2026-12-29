// (v1.0.3367) สินเชื่อสต็อกรถ: ดอกเบี้ยรายคัน รถที่ขายแล้วแต่ยังไม่ปิดยอด และเทียบยอดกับแบงก์ · ไฟล์ล้วน ใช้ใน worker ได้
import { isDelivered } from './bookingStatus.js'
import { formatDate } from './format.js'

const num = v => Number(v) || 0
const ymd = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
const gap = (a, b) => ymd(a) && ymd(b) ? Math.max(0, Math.round((Date.parse(ymd(b)) - Date.parse(ymd(a))) / 864e5)) : 0
const vin = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
const live = docs => (docs || []).filter(d => d && !d.deleted)

export const floorRate = cfg => cfg && cfg.rate !== '' && cfg.rate != null && Number(cfg.rate) >= 0 ? Number(cfg.rate) : null
export function splitFloorPlanDocs(docs) {
  return { cfg: live(docs).find(d => d.kind === 'settings') || null, units: live(docs).filter(d => d.kind !== 'settings') }
}
export const floorDays = (u, today) => gap(u.drawDate, today)
/** ดอกเบี้ยถึงวันที่ to หลังหักช่วงปลอดดอกเบี้ย · ยังไม่ตั้งอัตรา = null */
export function floorInterest(u, cfg, to, from = '') {
  const rate = floorRate(cfg)
  if (rate == null) return null
  const start = ymd(u.drawDate) && plus(ymd(u.drawDate), num(cfg.freeDays)), a = from && from > start ? from : start
  return a ? num(u.principal) * rate / 100 * gap(a, to) / 365 : 0
}

/** (v1.0.3373) ดอกเบี้ยที่เดินในเดือน ym ของทุกคัน ถึงวันนี้หรือสิ้นเดือน คันที่ปิดแล้วนับถึงวันปิด · ยังไม่ตั้งอัตรา = null */
export function monthInterest(units, cfg, ym, today) {
  if (floorRate(cfg) == null) return null
  const from = ym + '-01', next = plus(from, 31).slice(0, 8) + '01', end = today < next ? today : next
  return Math.round(live(units).filter(u => u.kind !== 'settings' && ymd(u.drawDate)).reduce((a, u) => a + floorInterest(u, cfg, u.status === 'active' || !ymd(u.paidDate) || ymd(u.paidDate) > end ? end : ymd(u.paidDate), from), 0))
}

/** วันที่ขายของรถแต่ละคัน จากใบจองที่ส่งมอบหรือตัดตัวเลขแล้ว จับด้วยเลขตัวถังเท่านั้น */
export function soldDates(bookings = []) {
  const out = new Map()
  for (const b of live(bookings)) if (isDelivered(b) && vin(b.vin).length >= 11) out.set(vin(b.vin), { date: ymd(b.actualDeliveryDate) || ymd(b.cutDate) || ymd(b.deliveryDate), who: b.custName || '', id: b.id })
  return out
}
/** สิ่งที่ต้องจัดการ: soldOpen = ขายแล้วยังไม่ปิดยอด (เลยกำหนดขึ้นก่อน) · twice = เลขตัวถังเดียวเบิกซ้ำ */
export function floorIssues(units, cfg, bookings, today) {
  const sold = soldDates(bookings), active = live(units).filter(u => u.kind !== 'settings' && u.status === 'active'), payDays = cfg?.payDays === '' || cfg?.payDays == null ? null : num(cfg.payDays)
  const soldOpen = active.filter(u => sold.has(vin(u.vin))).map(u => {
    const s = sold.get(vin(u.vin)), due = payDays != null && s.date ? plus(s.date, payDays) : ''
    return { u, ...s, due, late: due && due < today ? gap(due, today) : 0, days: gap(s.date, today) }
  }).sort((a, b) => b.late - a.late || b.days - a.days)
  const seen = new Map(); active.forEach(u => { const k = vin(u.vin); if (k.length >= 11) seen.set(k, [...(seen.get(k) || []), u]) })
  return { active, soldOpen, twice: [...seen.values()].filter(l => l.length > 1), total: active.reduce((a, u) => a + num(u.principal), 0) }
}
/** เงินต้นที่ค้างอยู่ ณ วันนั้น (คันที่ปิดหลังจากนั้นยังนับ) */
export const totalAt = (units, date) => live(units).filter(u => u.kind !== 'settings' && ymd(u.drawDate) && ymd(u.drawDate) <= date && (u.status === 'active' || ymd(u.paidDate) > date)).reduce((a, u) => a + num(u.principal), 0)
/** ยอดในระบบต่างจากใบแจ้งยอดของแบงก์เท่าไหร่ · ยังไม่เคยใส่ = null */
export const bankDiff = (cfg, total) => cfg?.bankBal === '' || cfg?.bankBal == null ? null : Math.round((total - num(cfg.bankBal)) * 100) / 100
export const soldText = x => `ขาย${x.date ? ` ${formatDate(x.date)}` : 'แล้ว'}${x.late ? ` เลยกำหนดปิดยอด ${x.late} วัน` : x.due ? ` ต้องปิดยอดภายใน ${formatDate(x.due)}` : x.days ? ` ผ่านมา ${x.days} วัน` : ''}`

/** บรรทัดในข้อความเช้าของการเงิน */
export function floorMorningLine(docs, bookings, today) {
  const { cfg, units } = splitFloorPlanDocs(docs), l = floorIssues(units, cfg, bookings, today).soldOpen
  return l.length ? `🏦 ขายแล้วยังไม่ปิดยอดสินเชื่อสต็อก ${l.length} คัน ${Math.round(l.reduce((a, x) => a + num(x.u.principal), 0)).toLocaleString('en-US')} บาท: ${l.slice(0, 3).map(x => `${x.u.model || 'รถ'} (${soldText(x)})`).join(' · ')}${l.length > 3 ? ` และอีก ${l.length - 3} คัน` : ''}` : ''
}
