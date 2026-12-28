// (v1.0.3305) ภาพรวมการดำเนินงาน ใช้นิยามเดียวกับหน้าสต็อก ศูนย์บริการ และหน้ายอดขาย · ไฟล์ล้วน
import { stockAgeDays } from './stockAge.js'
import { vehicleArrived } from './stockAnalysis.js'
import { isDelivered, isOpenBooking, deliveredMonth } from './bookingStatus.js'
import { closedIn, serviceRevenue } from './serviceRev.js'
import { openJob } from './techBoard.js'
import { carOf } from './carLabel.js'
import { toDate } from './format.js'

const SOLD = ['sold', 'ขายแล้ว', 'delivered', 'ส่งมอบแล้ว'], RESERVED = ['reserved', 'จอง', 'จองแล้ว'], TRANSIT = ['transit', 'กำลังขนส่ง', 'ระหว่างขนส่ง']
const alive = r => (r || []).filter(x => x && !x.deleted)
const n = d => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') / 864e5
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' })
const dayOf = v => { if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v; const d = v ? toDate(v) : null; return d && Number.isFinite(d.getTime()) ? DAY.format(d) : '' }
export const lastMonths = (today, k = 6) => Array.from({ length: k }, (_, i) => new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - k + i, 1)).toISOString().slice(0, 7))

export function opsFacts({ vehicles = [], jobs = [], bookings = [], pos = [], partPos = [], parts = [], staff = [], attendance = [], leaves = [], today }) {
  const cars = alive(vehicles).filter(v => !SOLD.includes(v.status) && (v.brand || v.model)), is = set => cars.filter(v => set.includes(v.status)).length
  const aged = cars.filter(v => !TRANSIT.includes(v.status)).map(v => ({ v, days: stockAgeDays(vehicleArrived(v), today) })).filter(x => x.days != null)
  const books = alive(bookings), live = alive(jobs), open = live.filter(openJob), month = today.slice(0, 7), closed = closedIn(live, month)
  const team = alive(staff).filter(s => !['inactive', 'resigned', 'ลาออก'].includes(s.status)), stock = alive(parts)
  const orders = [...alive(pos).filter(p => p.status === 'ordered').map(p => ({ p, name: p.title, path: '/finance/po' })), ...alive(partPos).filter(p => ['ordered', 'partial'].includes(p.status)).map(p => ({ p, name: p.supplier, path: '/service/parts-order' }))]
  const stuck = [
    ...aged.filter(x => x.days > 60).map(x => ({ kind: '🚗 รถค้างสต็อก', text: carOf(x.v), days: x.days, bad: x.days > 90, path: '/dms/aging' })),
    ...books.filter(b => isOpenBooking(b) && b.bookingDate).map(b => ({ kind: '📝 ใบจองค้าง', text: `${b.custName || 'ลูกค้า'} · ${b.status || ''}`, days: n(today) - n(dayOf(b.bookingDate)), path: '/crm/bookings' })).filter(x => x.days >= 14).map(x => ({ ...x, bad: x.days > 30 })),
    ...open.map(j => ({ kind: '🔧 งานซ่อมค้าง', text: [j.plate || j.jobNo, j.custName].filter(Boolean).join(' · '), days: n(today) - n(dayOf(j.createdAt)), path: '/service/jobs' })).filter(x => x.days >= 7).map(x => ({ ...x, bad: x.days > 14 })),
    ...orders.filter(o => o.p.expectedDate && dayOf(o.p.expectedDate) < today).map(o => ({ kind: '📦 ของสั่งมาช้า', text: o.name || 'ใบสั่งซื้อ', days: n(today) - n(dayOf(o.p.expectedDate)), path: o.path })).map(x => ({ ...x, bad: x.days > 7 })),
  ].filter(x => Number.isFinite(x.days)).sort((a, b) => b.bad - a.bad || b.days - a.days)
  const off = new Set(alive(leaves).filter(l => ['approved', 'อนุมัติ', 'อนุมัติแล้ว'].includes(l.status) && dayOf(l.from) <= today && (dayOf(l.to) || dayOf(l.from)) >= today).map(l => l.staffId || l.staff))
  return {
    stock: { total: cars.length, reserved: is(RESERVED), transit: is(TRANSIT), free: cars.length - is(RESERVED) - is(TRANSIT), avgDays: aged.length ? Math.round(aged.reduce((a, x) => a + x.days, 0) / aged.length) : null, over60: aged.filter(x => x.days > 60).length, noDate: cars.filter(v => !TRANSIT.includes(v.status)).length - aged.length },
    service: { open: open.length, parts: open.filter(j => j.status === 'waiting_parts').length, noTech: open.filter(j => !j.techName).length, closed: closed.length, revenue: serviceRevenue(closed), pickup: live.filter(j => j.status === 'done').length },
    supply: { open: orders.length, late: stuck.filter(x => x.kind === '📦 ของสั่งมาช้า').length, low: stock.filter(p => Number(p.minQty) > 0 && (Number(p.qty) || 0) <= Number(p.minQty)).length, value: stock.reduce((a, p) => a + (Number(p.qty) || 0) * (Number(p.unitCost) || 0), 0) },
    team: { total: team.length, present: new Set(alive(attendance).filter(a => a.checkIn && dayOf(a.date) === today).map(a => a.staffId || a.staffName || a.id)).size, leave: off.size },
    waitHand: books.filter(b => b.status === 'ตัดตัวเลขรอส่งมอบ').length,
    months: lastMonths(today).map(k => ({ k, n: books.filter(b => isDelivered(b) && deliveredMonth(b) === k).length })), stuck,
  }
}
