// (v1.0.3306) ตู้กุญแจ · ไฟล์ล้วน
export const KEY_STATUS = { in_cabinet: ['อยู่ในตู้', '🔐', 'success', 'คืนเข้าตู้'], checked_out: ['เบิกอยู่', '🔑', 'warning', 'เบิกโดย'], missing: ['หาไม่เจอ', '🚨', 'danger', 'แจ้งหาไม่เจอ คนล่าสุด'] }
const SOLD = ['sold', 'ขายแล้ว', 'delivered', 'ส่งมอบแล้ว'], vin = s => String(s || '').replace(/[\s-]/g, '').toUpperCase()
const RANK = { missing: 0, checked_out: 1, in_cabinet: 2 }
export function keyBoard(keys = [], cars = [], now = Date.now()) {
  const sold = new Set(cars.filter(c => SOLD.includes(c.status) && vin(c.vin)).map(c => vin(c.vin)))
  const list = keys.map(k => ({ ...k, long: k.status === 'checked_out' && !!k.since && now - new Date(k.since) > 864e5, sold: !!vin(k.vin) && sold.has(vin(k.vin)) }))
    .sort((a, b) => (RANK[a.status] ?? 3) - (RANK[b.status] ?? 3) || String(a.slot).localeCompare(String(b.slot), 'th', { numeric: true }))
  return { list, long: list.filter(k => k.long).length, sold: list.filter(k => k.sold).length }
}
/** รถในสต็อกที่ยังไม่มีกุญแจในตู้ (รู้เลขตัวถังเท่านั้น) */
export const carsWithoutKey = (cars = [], keys = []) => { const has = new Set(keys.map(k => vin(k.vin)).filter(Boolean)); return cars.filter(c => !c.deleted && !SOLD.includes(c.status) && vin(c.vin) && !has.has(vin(c.vin))) }
/** ข้อมูลที่บันทึกเมื่อกุญแจย้ายที่ พร้อมประวัติ 50 ครั้งล่าสุด */
export const keyMove = (k, to, { holder = null, purpose = null, by = '', at = new Date().toISOString() } = {}) => ({ status: to, holder: holder || null, purpose: purpose || null, since: to === 'missing' ? k.since || at : at, log: [...(k.log || []), { to, holder: holder || '', purpose: purpose || '', by, at }].slice(-50) })
