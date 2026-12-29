// (v1.0.3312) ตารางเช็กระยะที่ร้านตั้งไว้ → เติมรายการในใบงานและตั้งเตือนครั้งหน้าให้ตรงรุ่น (เดิมตารางนี้มีไว้ดูอย่างเดียว ทุกรุ่นถูกเตือนที่ 6 เดือน/10,000 กม. เท่ากันหมด)
import { carLabel } from './carLabel.js'
const n = v => Number(v) || 0
const key = s => String(s || '').toLowerCase().replace(/[^a-z0-9ก-๙]+/g, '')

export const planItems = s => (s?.items || []).map(it => typeof it === 'string' ? { name: it, partPrice: 0, laborPrice: 0 } : { name: it.name || '', partPrice: n(it.partPrice), laborPrice: n(it.laborPrice) }).filter(i => i.name)
export const stepLabel = s => [n(s.intervalKm) && `${n(s.intervalKm).toLocaleString('en-US')} กม.`, n(s.intervalMonths) && `${n(s.intervalMonths)} เดือน`].filter(Boolean).join(' หรือ ')

/** แถวตารางของรุ่นนี้ (ชื่อรุ่นตรงที่สุดชนะ ไม่ตรงเลย = ว่าง ไม่เดาข้ามรุ่น) เรียงตามระยะ · strict = ต้องชื่อรุ่นเดียวกันเป๊ะ (ใช้ตอนระบบตั้งเตือนเอง ไม่มีคนตรวจ) */
export function stepsFor(rows = [], car = {}, strict = false) {
  const name = key(carLabel(car.brand, car.model)), model = key(car.model)
  if (!model) return []
  const hit = rows.filter(s => { if (!s || s.deleted || !key(s.model)) return false; const m = key(s.model); return m === model || name === key(carLabel(s.brand, s.model)) || (!strict && m.length >= 3 && name.includes(m)) })
  const best = Math.max(0, ...hit.map(s => key(s.model).length))
  return hit.filter(s => key(s.model).length === best).sort((a, b) => n(a.intervalKm) - n(b.intervalKm) || n(a.intervalMonths) - n(b.intervalMonths))
}
/** ระยะที่ใกล้เลขไมล์ที่สุด · ไม่มีเลขไมล์ = ยังไม่รู้ */
export const dueStep = (steps = [], km = 0) => n(km) > 0 ? steps.filter(s => n(s.intervalKm)).reduce((a, s) => !a || Math.abs(n(s.intervalKm) - km) < Math.abs(n(a.intervalKm) - km) ? s : a, null) : null
/** ครั้งหน้า: ระยะถัดจากที่เพิ่งทำ { km, months } · ตารางไม่บอก = null */
export function nextStep(steps = [], km = 0) {
  const now = dueStep(steps, km)
  if (!now) return null
  const at = Math.max(n(km), n(now.intervalKm)), s = steps.find(x => n(x.intervalKm) > at)
  return s ? { km: n(s.intervalKm), months: n(s.intervalMonths) > n(now.intervalMonths) && n(now.intervalMonths) ? n(s.intervalMonths) - n(now.intervalMonths) : 0 } : null
}
/** รายการในตาราง → ช่องของใบงาน: อะไหล่ (ผูกกับคลังถ้าชื่อตรง) ค่าแรงรวม และรายละเอียดงาน */
export function fillFrom(step, match = () => null) {
  const items = planItems(step)
  return {
    parts: items.filter(i => i.partPrice > 0).map(i => { const p = match(i.name); return { partId: p?.id || '', name: p?.name || i.name, qty: 1, price: i.partPrice, cost: n(p?.unitCost), unit: p?.unit || '' } }),
    labor: items.reduce((a, i) => a + i.laborPrice, 0), desc: `เช็กระยะ ${stepLabel(step)}: ${items.map(i => i.name).join(', ')}`,
  }
}
