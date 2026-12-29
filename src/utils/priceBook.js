// (v1.0.3319) ตารางราคาอ่านจากฐานข้อมูลรุ่นรถที่เดียว — ชุดเดียวกับใบเสนอราคา ใบจอง และ LAMI
// เดิมหน้านี้มีรายการราคาแยกของตัวเอง (vehicle_models) แก้แล้วใบเสนอราคาไม่เปลี่ยนตาม
import { inStockByModel, agingRows } from './stockAnalysis.js'
import { pace, priceKey, priceSignals, readyCars } from './priceSignals.js'
import { discountWatch } from './discountWatch.js'
import { carPromo } from './promoQuestions.js'
import { mine as shopCar } from './shopModels.js'
import { carLabel } from './carLabel.js'

const flat = v => String(v || '').toLowerCase().replace(/\s+/g, '')
/** รถพร้อมขายในสต็อกที่เป็นรุ่นย่อยนี้ */
export const carsOfVariant = (v, vehicles = []) => readyCars(vehicles).filter(c => priceKey(c) === priceKey(v) && flat(c.variant) && flat(c.variant) === flat(v.variant))

/** รุ่นรถ → รุ่นย่อยเรียงถูกไปแพง · all = รวมยี่ห้อที่ร้านไม่ได้ขาย */
export function priceBook({ catalog = [], vehicles = null, bookings = [], programs = [], today, all = false }) {
  const ready = readyCars(vehicles || []), stockBy = inStockByModel(ready), ages = agingRows(ready, today)
  const disc = new Map((discountWatch(bookings, today)?.models || []).map(d => [d.key, d]))
  const by = new Map()
  for (const v of catalog) {
    if (!(Number(v.price) > 0) || (!all && !shopCar(v))) continue
    const id = `${v.brand} ${v.model} ${v.year || ''}`.trim()
    if (!by.has(id)) by.set(id, { id, brand: v.brand, model: String(v.model), year: v.year || '', cars: [] })
    const promo = carPromo(programs, { car: carLabel(v.brand, v.model, v.variant), price: Number(v.price), today })
    by.get(id).cars.push({ v, price: Number(v.price), promo, rival: Number(v.competitorPrice) || 0, stock: carsOfVariant(v, ready).length })
  }
  return [...by.values()].map(m => {
    m.cars.sort((a, b) => a.price - b.price)
    const k = priceKey(m), stock = stockBy.get(k) || 0, first = m.cars[0], rival = m.cars.find(c => c.rival)
    const x = { stock, price: (rival || first).price, rival: rival?.rival || 0, disc: disc.get(k) || null, oldest: Math.max(0, ...ages.filter(a => a.key === k).map(a => a.days)), ...pace(m, bookings, stock, today) }
    return { ...m, key: k, from: first.price, to: m.cars.at(-1).price, stock, booked: x.booked, signals: vehicles ? priceSignals(x) : [] }
  })
}

/** ช่องที่ต้องบันทึกเมื่อเปลี่ยนราคา (ราคาต่ำสุด/สูงสุดที่เคยเท่าราคาเดิมขยับตามไปด้วย) */
export function priceFields(v, { price, rival }) {
  const old = Number(v.price) || 0, out = { price, competitorPrice: rival || 0 }
  for (const k of ['priceMin', 'priceMax']) if (v[k] == null || !Number(v[k]) || Number(v[k]) === old) out[k] = price
  return out
}

/** ราคาที่พิมพ์ไว้ในตารางเดิม ซึ่งไม่เคยไปถึงใบเสนอราคา และยังไม่ตรงกับฐานข้อมูลรุ่น */
export function oldPrices(legacy = [], book = []) {
  return legacy.filter(r => r && !r.deleted && !r.movedAt && Number(r.basePrice) > 0).map(r => {
    const m = book.find(b => b.key === priceKey(r)), base = Number(r.basePrice), promo = Number(r.promotionPrice) || 0
    return { id: r.id, name: `${r.brand || ''} ${r.model || ''}`.trim(), base, promo, now: m?.from || 0, same: !!m && !promo && m.cars.some(c => c.price === base) }
  }).filter(r => !r.same)
}
