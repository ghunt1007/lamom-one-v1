// (v1.0.2917) ฟอร์มจองด่วนจากหน้าลูกค้า — ใช้รุ่น/รุ่นย่อย/สีที่เซลส์พิมพ์มา และเติมราคาตั้งของรุ่นย่อยนั้น
// (เดิมเติม "งบลูกค้า" เป็นราคาขาย และใบเสนอของรุ่นเก่าทับรุ่นที่เพิ่งพิมพ์)
import { findModels } from './modelQuestions.js'
import { variantIn, storeModel } from './variantPick.js'
import { modelKey } from './orderNeeds.js'

const COLOR = /สี\s*((?:ขาว|ดำ|เทา|เงิน|แดง|น้ำเงิน|ฟ้า|เขียว|เหลือง|ส้ม|ม่วง|ทอง|น้ำตาล|ครีม|ชมพู|บรอนซ์|เบจ)(?:มุก|ด้าน|เข้ม|อ่อน)?)/

/** สีที่พิมพ์มาในประโยค ("S05 สีดำ" → "ดำ") · ไม่มี = '' */
export const colorSaid = t => (String(t || '').match(COLOR) || [])[1] || ''

/** ชื่อรถที่พิมพ์ → { brand, model, variant, price, options } · รุ่นมีหลายรุ่นย่อยและยังไม่ได้บอก = variant '' + options ให้เลือก · ไม่รู้จัก = null */
export function bookingCar(label, vehicles = []) {
  const found = String(label || '').trim() ? findModels(label, vehicles)[0] : null
  const vs = found ? vehicles.filter(v => v && String(v.model).trim() === found && Number(v.price) > 0) : []
  if (!vs.length) return null
  const v = variantIn(label, vs) || (vs.length === 1 ? vs[0] : null), model = storeModel(found, vehicles)
  const name = x => [/^\d/.test(found) ? '' : x.brand, model, x.variant].filter(Boolean).join(' ')
  return { brand: vs[0].brand || '', model, variant: v?.variant || '', price: Number(v?.price) || 0, label: v ? name(v) : '',
    options: v ? [] : [...vs].sort((a, b) => a.price - b.price).map(x => ({ label: name(x), variant: x.variant || '', price: Number(x.price) })) }
}

/** ใบเสนอที่ค้างอยู่เป็นรถคันเดียวกับที่พิมพ์มาไหม (ไม่ได้พิมพ์รุ่นมา = ใช้ใบเสนอได้เลย) */
export function quoteFitsCar(quoteLabel, typed, vehicles = []) {
  if (!String(typed || '').trim()) return true
  const a = bookingCar(quoteLabel, vehicles), b = bookingCar(typed, vehicles)
  if (!a || !b) return modelKey({ model: quoteLabel }).includes(modelKey({ model: typed }))
  return a.model === b.model && (!b.variant || !a.variant || a.variant === b.variant)
}

/** รุ่น (+รุ่นย่อย) ที่พิมพ์มาในประโยคจอง "จองให้วิภา S05 max สีดำ" → "S05 max" */
export const carSaid = t => (String(t || '').match(/[A-Za-z]{1,6}\s?\d{1,3}(?![\d,])(?:\s+(?:max|plus|lite|pro|bev|reev|ev|long|range|standard|premium|luxury))*/i) || [''])[0].trim()

/** ท้ายลิงก์เปิดฟอร์มจอง: รุ่น + สีที่พิมพ์มา */
export const bookingLinkTail = t => { const c = carSaid(t), k = colorSaid(t); return `${c ? '&car=' + encodeURIComponent(c) : ''}${k ? '&color=' + encodeURIComponent(k) : ''}` }
/** (v1.0.2923) สั่งจองรุ่นที่ไม่ใช่รุ่นในใบจองเดิม → ชื่อรุ่นที่สั่ง ('' = รุ่นเดียวกัน/ไม่ได้บอกรุ่น) */
export const otherCar = (tail, b) => { const c = new URLSearchParams(tail || '').get('car') || '', k = v => String(v || '').toLowerCase().replace(/\s+/g, ''); const have = k([b?.brand, b?.model, b?.variant].filter(Boolean).join('')); return c && have && !have.includes(k(c.split(/\s+/)[0])) ? c.toUpperCase() : '' }
