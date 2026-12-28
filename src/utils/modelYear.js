// (v1.0.3307) เปลี่ยนรุ่นปี: นับรถปีเก่าจากสต็อกจริง (เดิมพิมพ์จำนวนเอง) · ไฟล์ล้วน
import { carOf } from './carLabel.js'
import { stockAgeDays } from './stockAge.js'
const OUT = ['sold', 'ขายแล้ว', 'delivered', 'ส่งมอบแล้ว']
export const ce = y => { const n = Number(y) || 0; return n > 2400 ? n - 543 : n }
const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
const same = (v, name) => { const a = key(carOf(v)), b = key(v.model), n = key(name); return !!n && (a === n || b === n || (!!b && n.endsWith(b) && n.startsWith(key(v.brand)))) }
export function modelYearView({ changes = [], vehicles = [], today = '' }) {
  const stock = vehicles.filter(v => v && !v.deleted && !OUT.includes(v.status) && ce(v.year)), used = new Set()
  const row = v => ({ id: v.id, name: carOf(v), vin: v.vin || '', color: v.color || '', year: ce(v.year), days: stockAgeDays(v.arrivedAt, today), booked: v.status === 'reserved', cost: Number(v.cost) || 0 })
  const rows = changes.filter(c => c && !c.deleted).map(c => {
    const old = stock.filter(v => same(v, c.model) && ce(v.year) <= ce(c.oldYear)).map(v => { used.add(v.id); return row(v) })
    const live = !!c.effectiveDate && c.effectiveDate <= today, gap = Number(c.newPrice) > 0 && Number(c.oldPrice) > 0 ? Number(c.newPrice) - Number(c.oldPrice) : null
    return { ...c, old, free: old.filter(v => !v.booked).length, live, days: c.effectiveDate && !live ? Math.round((Date.parse(c.effectiveDate) - Date.parse(today)) / 864e5) : null, gap }
  }).sort((a, b) => a.live - b.live || String(a.effectiveDate || '9').localeCompare(String(b.effectiveDate || '9')))
  // รถปีก่อน ๆ ที่ยังอยู่ แม้ไม่มีใครลงเรื่องเปลี่ยนรุ่นปี
  const year = ce(today.slice(0, 4)), other = stock.filter(v => !used.has(v.id) && ce(v.year) < year).map(row).sort((a, b) => a.year - b.year || (b.days ?? 0) - (a.days ?? 0))
  const all = new Set([...used, ...other.map(o => o.id)])
  return { rows, other, oldCars: all.size, oldCost: stock.filter(v => all.has(v.id)).reduce((s, v) => s + (Number(v.cost) || 0), 0), noCost: stock.filter(v => all.has(v.id) && !Number(v.cost)).length }
}
