// (v1.0.3278) รุ่นที่ร้านขาย เรียงรุ่นใหม่ก่อน — ใช้กับบทฝึก และรุ่นที่ขึ้นให้ตอนเปิดหน้าเทียบรถ
import { DEALER_BRANDS } from '../data/vehicleList.js'

export const ev = v => String(v?.fuel || '').toUpperCase() === 'BEV'
export const mine = v => v && Number(v.price) > 0 && DEALER_BRANDS.includes(String(v.brand || '').toLowerCase())

/** รุ่นที่ร้านขาย ปีใหม่สุดก่อน (ไฟฟ้าล้วนขึ้นก่อน) */
export function shopModels(vehicles = []) {
  const by = new Map()
  vehicles.filter(mine).forEach(v => { const k = `${v.brand} ${v.model}`, o = by.get(k); if (!o || (Number(v.year) || 0) > o.year) by.set(k, { brand: v.brand, model: String(v.model), year: Number(v.year) || 0, ev: ev(v), n: (o?.n || 0) }) ; by.get(k).n++ })
  return [...by.values()].sort((a, b) => b.year - a.year || Number(b.ev) - Number(a.ev) || b.n - a.n)
}

/** รถที่ขึ้นให้ตอนเปิดหน้าเทียบ: รุ่นย่อยราคาเริ่มต้นของ n รุ่นแรกที่ร้านขาย (ไม่มีเลย = n คันแรกในรายการ) */
export function startCars(vehicles = [], n = 2) {
  const out = shopModels(vehicles).slice(0, n).map(m => vehicles.filter(v => mine(v) && v.brand === m.brand && String(v.model) === m.model).sort((a, b) => a.price - b.price)[0]).filter(Boolean)
  return out.length >= n ? out : vehicles.slice(0, n)
}
