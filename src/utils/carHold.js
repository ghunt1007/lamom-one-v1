// (v1.0.3305) กันรถในสต็อกจริงให้ลูกค้าถึงวันที่กำหนด (เดิมเป็นรายชื่อรถอีกชุดที่พิมพ์เอง ไม่ตรงกับสต็อก) · ไฟล์ล้วน
const SOLD = ['sold', 'ขายแล้ว', 'delivered', 'ส่งมอบแล้ว', 'demo'], RESERVED = ['reserved', 'จอง', 'จองแล้ว']
const vin = s => { const v = String(s || '').replace(/[\s-]/g, '').toUpperCase(); return v.length >= 6 ? v : '' }
const alive = r => (r || []).filter(x => x && !x.deleted)
export const HOLD = { expired: ['หมดเวลากัน', 'danger'], held: ['กันไว้', 'warning'], booked: ['จองแล้ว', 'primary'], free: ['ว่าง', 'success'] }

export function holdRows({ vehicles = [], bookings = [], old = [], today }) {
  const byVin = new Map(alive(bookings).filter(b => vin(b.vin) && !['ถอนจอง', 'ยกเลิก'].includes(b.status)).map(b => [vin(b.vin), b]))
  const cars = alive(vehicles).filter(v => !SOLD.includes(v.status) && (v.brand || v.model)).map(v => {
    const h = v.hold?.customer ? v.hold : null, b = byVin.get(vin(v.vin)) || null
    const state = b ? 'booked' : h ? h.until && h.until < today ? 'expired' : 'held' : RESERVED.includes(v.status) ? 'booked' : 'free'
    return { v, hold: h, booking: b, state }
  })
  const order = Object.keys(HOLD)
  cars.sort((a, b) => order.indexOf(a.state) - order.indexOf(b.state) || String(a.hold?.until || '9').localeCompare(String(b.hold?.until || '9')) || `${a.v.brand}${a.v.model}`.localeCompare(`${b.v.brand}${b.v.model}`))
  // รายการล็อกที่พิมพ์ไว้ในหน้าเดิมและยังค้างอยู่
  return { cars, old: alive(old).filter(o => ['reserved', 'locked'].includes(o.status)) }
}
export const holdPatch = (v, h) => ({ hold: { ...h, from: RESERVED.includes(v.status) ? v.hold?.from || 'available' : v.status || 'available' }, status: 'reserved' })
/** คืนสถานะเดิมก่อนกัน · รถที่มีใบจองแล้วคงเป็นจองแล้ว */
export const releasePatch = (v, booked = false) => ({ hold: null, ...(booked ? {} : { status: v.hold?.from || 'available' }) })
export const holdText = h => !h?.customer ? '' : `🔐 กันให้ ${h.customer}${h.until ? ` ถึง ${h.until.slice(8, 10)}/${h.until.slice(5, 7)}` : ''}`
