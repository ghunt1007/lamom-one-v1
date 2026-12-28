// (v1.0.3279) ข้อมูลจริงก่อนตัดสินใจปรับราคา ต่อรุ่น — ยอดจอง 90 วัน สต็อก คันที่ค้างนานสุด ส่วนลดที่ให้จริง ราคาคู่แข่งที่ร้านกรอก
// ไม่คิดราคาให้: เดิมหน้านี้คูณ 0.94 หรือบวก 5,000 เองแล้วเรียกว่า "ราคา AI" · ฟังก์ชันล้วน
import { modelKey } from './orderNeeds.js'
import { isCancelled } from './bookingStatus.js'
import { agingRows, inStockByModel } from './stockAnalysis.js'
import { money } from './discountWatch.js'

/** รุ่นเดียวกันแม้ชื่อในรายการติดปี "S07 (2026)" */
export const priceKey = m => modelKey({ ...m, model: String(m?.model || '').replace(/\s*\(?\b20[2-3]\d\b\)?/, '') })
const day = v => String(v || '').slice(0, 10)
const baht = v => '฿' + Math.round(v).toLocaleString('en-US')

/** จอง 90 วัน + พอขายอีกกี่เดือน (null = ไม่มียอดจองให้เทียบ) */
export function pace(m, bookings = [], stock = 0, today) {
  const from = new Date(Date.parse(today + 'T00:00:00Z') - 89 * 86400000).toISOString().slice(0, 10), k = priceKey(m)
  const booked = k ? bookings.filter(b => b && !b.deleted && !isCancelled(b) && priceKey(b) === k && day(b.bookingDate) >= from && day(b.bookingDate) <= today).length : 0
  return { booked, months: booked ? stock / (booked / 3) : null }
}

/** x = { stock, booked, months, oldest (วัน), price, rival, disc: {avg,n}|null } → [{ tone, text }] */
export function priceSignals(x) {
  const out = []
  if (x.stock > 0 && !x.booked) out.push({ tone: 'warning', text: `มีรถพร้อมขาย ${x.stock} คัน แต่ 90 วันนี้ยังไม่มีใครจอง ควรดูโปรหรือราคาก่อนรุ่นอื่น` })
  else if (x.months >= 3) out.push({ tone: 'warning', text: `รถพร้อมขายพอขายอีกราว ${Math.round(x.months)} เดือน ขายช้ากว่าของที่มี` })
  else if (x.booked && !x.stock) out.push({ tone: 'success', text: 'มีคนจองเรื่อยๆ แต่ไม่มีรถพร้อมขาย ยังไม่ต้องลด' })
  else if (x.months != null && x.months < 1) out.push({ tone: 'success', text: 'รถพร้อมขายพอขายไม่ถึงเดือน ยังไม่ต้องรีบลด' })
  if (x.oldest >= 90 && x.stock > 0) out.push({ tone: 'warning', text: `คันที่ค้างนานสุดอยู่มา ${x.oldest} วัน` })
  if (x.rival > 0 && x.price > 0 && x.rival !== x.price) out.push(x.rival < x.price ? { tone: 'warning', text: `คู่แข่งถูกกว่าเรา ${baht(x.price - x.rival)}` } : { tone: 'success', text: `เราถูกกว่าคู่แข่ง ${baht(x.rival - x.price)}` })
  if (x.disc?.avg > 0) out.push({ tone: 'secondary', text: `ที่ผ่านมาลดเพิ่มให้ลูกค้าเฉลี่ย ${baht(x.disc.avg)}/คัน (${x.disc.n} ใบ)` })
  return out
}

/** รถพร้อมขาย นิยามเดียวกับที่ LAMI ตอบ (ไม่รวมคันที่จองแล้วหรือกำลังขนส่ง) */
export const readyCars = (vehicles = []) => (vehicles || []).filter(v => v && !v.deleted && v.status === 'available')

/** ทุกรุ่นที่มีในสต็อกหรือมีคนจองใน 90 วัน */
export function paceRows(all = [], bookings = [], today) {
  const vehicles = readyCars(all)
  const stockBy = inStockByModel(vehicles), ages = agingRows(vehicles, today), by = new Map()
  for (const r of [...vehicles, ...bookings]) { const k = r && !r.deleted && priceKey(r); if (k && !by.has(k)) by.set(k, r) }
  return [...by].map(([key, r]) => {
    const stock = stockBy.get(key) || 0
    return { key, name: `${r.brand || ''} ${r.model || ''}`.trim(), stock, oldest: Math.max(0, ...ages.filter(a => a.key === key).map(a => a.days)), ...pace(r, bookings, stock, today) }
  }).filter(r => r.stock || r.booked)
}

const line = r => `• ${r.name} พร้อมขาย ${r.stock} คัน จอง 90 วัน ${r.booked} คัน${r.months == null ? '' : r.months < 1 ? ' · พอขายไม่ถึงเดือน' : ` · พอขายราว ${Math.round(r.months)} เดือน`}${r.oldest >= 60 && r.stock ? ` · ค้างนานสุด ${r.oldest} วัน` : ''}`
/** a = { slow: ถามว่าควรลดรุ่นไหน, q } */
export function paceText(rows = [], a = {}) {
  const flat = String(a.q || '').toLowerCase().replace(/[^a-z0-9ก-๙+]/g, '')
  const one = rows.filter(r => r.key.length > 1 && flat.includes(r.key)).sort((x, y) => y.key.length - x.key.length)[0]
  if (one) return [line(one).replace('• ', '📦 '), ...priceSignals(one).map(s => `💡 ${s.text}`).slice(0, 2)].join('\n')
  const has = rows.filter(r => r.stock)
  if (!has.length) return '📦 ตอนนี้ไม่มีรถพร้อมขายในสต็อก'
  const order = has.sort((x, y) => (y.months ?? Infinity) - (x.months ?? Infinity) || y.oldest - x.oldest)
  if (!a.slow) return ['📦 รถพร้อมขายพอขายอีกแค่ไหน (เทียบยอดจอง 90 วัน)', ...order.slice(0, 8).map(line)].join('\n')
  const slow = order.filter(r => r.months == null || r.months >= 3)
  if (!slow.length) return '✅ ยังไม่มีรุ่นที่ขายช้ากว่าของที่มี จึงยังไม่มีรุ่นที่ต้องรีบลดราคา'
  return ['💲 รุ่นที่ควรดูราคาหรือโปรก่อน (ของมีมากกว่าที่ขายได้)', ...slow.slice(0, 6).map(line), 'ℹ️ จัดตามยอดจอง 90 วันเทียบรถพร้อมขาย ลดเท่าไหร่ให้ผู้จัดการตัดสินใจ'].join('\n')
}
