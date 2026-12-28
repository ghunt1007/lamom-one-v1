// (v1.0.3280) ฟอร์มไหนก็พิมพ์ชื่อลูกค้าแล้วเลือกจากรายชื่อเดิมได้ → เบอร์ รุ่นรถ ทะเบียน เลขตัวถัง เติมให้เฉพาะช่องที่ยังว่าง
// และช่องรุ่นรถมีรายชื่อรุ่นที่ร้านขายให้เลือก · ฟังทั้งแอปจากที่เดียว ไม่ต้องแก้ทีละหน้า
// ช่องที่หน้านั้นทำตัวเลือกไว้เองแล้ว (data-cp หรือ list=) ไม่แตะ
import { matchCustomers, customerFullName } from './customerPick.js'
import { plateKey } from './nextService.js'
import { isCancelled } from './bookingStatus.js'

const TEXT = ['text', 'tel', 'search', '']

/** ช่องนี้คืออะไร ดูจากป้ายที่คนเห็นและ id → cust | phone | brand | model | car (รุ่น+ทะเบียน) | plate | vin | null */
export function fieldKind({ id = '', label = '', placeholder = '', type = 'text' } = {}) {
  if (!TEXT.includes(type) || type === 'search') return null
  const l = String(label).replace(/[*:（(].*$/, '').replace(/[^\u0E00-\u0E7Fa-zA-Z/ -]/g, ' ').replace(/\s+/g, ' ').trim(), p = String(placeholder)
  if (/ค้นหา|พิมพ์เพื่อหา/.test(p + l)) return null
  if (/^(?:เบอร์|โทร|เบอร์โทร)/.test(l)) return 'phone'
  if (/^(?:vin|เลขตัวถัง|เลขถัง)/i.test(l)) return 'vin'
  if (/^(?:ทะเบียน|เลขทะเบียน|ป้ายทะเบียน)(?:รถ)?$/.test(l)) return 'plate'
  if (/^รถ \/ ทะเบียน$/.test(l)) return 'car'
  if (/^(?:ยี่ห้อ|แบรนด์)(?:รถ)?$/.test(l)) return 'brand'
  if (/^(?:รุ่นรถ|รุ่น|รถ|รถใหม่ที่สนใจ|รถที่สนใจ|รุ่นที่สนใจ|รถ รุ่น|รถ\/รุ่น|แบรนด์ \/ รุ่น)$/.test(l)) return 'model'
  if (/^(?:ลูกหนี้|ชื่อ\s?\/\s?บริษัท)$|^(?:ชื่อ)?ลูกค้า$|^ชื่อ[- ]?(?:นามสกุล)?\s*ลูกค้า$/.test(l)) return 'cust'
  if (/^ชื่อ(?:[- ]นามสกุล)?$/.test(l) && (/(?:cust|customer|cname)$/i.test(id) || /ลูกค้า/.test(p))) return 'cust'
  if (!l && /ลูกค้า/.test(p) && /(?:cust|customer|cname)$/i.test(id)) return 'cust'
  return null
}

const ten = v => String(v || '').replace(/\D/g, '').slice(-9)
const sameName = (a, b) => { const k = x => String(x || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, ''); return k(a) && k(a) === k(b) }

/** ใบจองล่าสุดที่ยังไม่ถอนของลูกค้าคนนี้ (รหัสลูกค้า > เบอร์ > ชื่อตรงกัน) */
export function bookingOf(c, bookings = []) {
  const live = bookings.filter(b => b && !b.deleted && !isCancelled(b)).sort((a, b) => String(b.bookingDate || '').localeCompare(String(a.bookingDate || '')))
  const p = ten(c.phone)
  return live.find(b => b.customerId && b.customerId === c.id) || (p.length === 9 ? live.find(b => !b.customerId && ten(b.phone || b.custPhone) === p) : live.find(b => !b.customerId && sameName(b.custName, customerFullName(c)))) || null
}

/** พิมพ์ชื่อ เบอร์ หรือทะเบียน → ลูกค้าเดิมไม่เกิน n คน */
export function findPeople(kind, text, custs = [], n = 4) {
  const t = String(text || '').trim()
  if (kind === 'plate') { const p = plateKey(t); return p.length < 3 ? [] : custs.filter(c => c && !c.deleted && plateKey(c.plate || c.vehiclePlate).includes(p)).slice(0, n) }
  if (kind === 'phone') return t.replace(/\D/g, '').length < 4 ? [] : matchCustomers(custs, t, n)
  return t.length < 2 ? [] : matchCustomers(custs, t, n)
}

/** ค่าที่เติมได้ — hasBrand = ฟอร์มมีช่องยี่ห้อแยก ช่องรุ่นจึงใส่แค่ชื่อรุ่น */
export function fillFor(c, b, hasBrand = false) {
  const brand = b?.brand || c.brand || '', model = b?.model || c.interestedModel || c.model || ''
  const full = brand && model && !String(model).toLowerCase().startsWith(String(brand).toLowerCase()) ? `${brand} ${model}` : model
  const bare = brand && full !== model ? model : String(model).slice(String(model).toLowerCase().startsWith(String(brand).toLowerCase()) ? brand.length : 0).trim() || model
  const plate = b?.plate || c.plate || c.vehiclePlate || ''
  return { cust: customerFullName(c), phone: c.phone || '', brand, model: hasBrand ? bare : full, car: [full, plate].filter(Boolean).join(' '), plate, vin: b?.vin || c.vin || '' }
}
