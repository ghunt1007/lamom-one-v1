// (v1.0.2898) รุ่นย่อยที่ลูกค้าสนใจ — interestedModel เก็บชื่อรุ่นล้วน (ใช้จับคู่สต็อก/ใบจอง)
// ส่วน "BEV MAX" เก็บคู่กันใน interestedVariant เพื่อให้ใบเสนอ/ค่างวด/ไฟแนนซ์ไม่กลับไปใช้รุ่นถูกสุด
import { findModels } from './modelQuestions.js'
import { variantIn, storeModel } from './variantPick.js'
import { modelKey } from './orderNeeds.js'

/** "S05 max" → { model: 'S05', variant: 'S05 BEV MAX' } · ไม่รู้จักรุ่น = null · ไม่ระบุรุ่นย่อย variant = '' */
export function splitInterest(text, vehicles = []) {
  const found = findModels(text, vehicles)[0]
  if (!found) return null
  const model = storeModel(found, vehicles)
  const v = variantIn(text, vehicles.filter(x => x && String(x.model).trim() === found && Number(x.price) > 0))
  return { model, variant: v?.variant ? `${model} ${v.variant}` : '' }
}

/** ชื่อรถที่ลูกค้าสนใจแบบละเอียดที่สุด · แก้รุ่นที่อื่นแล้วรุ่นย่อยเดิมไม่ตรง = ใช้แค่ชื่อรุ่น */
export function carWanted(c) {
  const model = String(c?.interestedModel || '').trim(), full = String(c?.interestedVariant || '').trim()
  const a = modelKey({ model }), b = modelKey({ model: full })
  return a && b && b.length > a.length && b.startsWith(a) ? full : model
}

/** ช่องที่ต้องบันทึกเมื่อมีคนพิมพ์/เอกสารเขียนรุ่นมา: พบรุ่นย่อย = แยกเก็บ 2 ช่อง · ไม่พบ = เก็บตามที่เขียน */
export function interestFields(text, vehicles = []) {
  const raw = String(text || '').trim(), car = raw ? splitInterest(raw, vehicles) : null
  return car?.variant ? { interestedModel: car.model, interestedVariant: car.variant } : { interestedModel: raw }
}

/** (v1.0.2915) ราคาตั้งของรถที่ลูกค้าสนใจ (รู้รุ่นย่อย = ราคารุ่นนั้น · ไม่รู้ = รุ่นเริ่มต้น) → { price, car } | null */
export function wantedPrice(c, vehicles = []) {
  const car = carWanted(c), found = car ? findModels(car, vehicles)[0] : null
  const vs = found ? vehicles.filter(x => x && String(x.model).trim() === found && Number(x.price) > 0) : []
  if (!vs.length) return null
  const v = variantIn(car, vs) || vs.reduce((a, b) => (b.price < a.price ? b : a))
  return { price: Number(v.price), car: `${storeModel(found, vehicles)}${v.variant ? ' ' + v.variant : ''}` }
}

/** (v1.0.2915) "เปลี่ยนเป็นตัวท็อป" / "อยากได้ตัว MAX" (ไม่บอกรุ่น) → ช่องที่ต้องบันทึก โดยใช้รุ่นที่สนใจอยู่ · null = ไม่ใช่เรื่องนี้ */
const VARIANT_SAY = /^(?:ขอ|จะ|อยาก)?\s*(?:เปลี่ยน|ขยับ|อัป(?:เกรด)?|อัพ(?:เกรด)?|สนใจ|อยากได้|เอา|เลือก)(?:จาก.{2,20}?)?\s*(?:เป็น|ไป|มา)?\s*((?:ตัว|รุ่น)\s*(?:ท็อป|ทอป|เริ่มต้น|ล่าง|ถูกสุด|แพงสุด|[A-Za-z][\w +-]{1,20}))(?:แทน|แล้ว)?$/i
/** คำที่บอกรุ่นย่อย ("ตัวท็อป") จากประโยคเปลี่ยนใจ · '' = ไม่ใช่ */
export const variantWord = text => (String(text || '').trim().match(VARIANT_SAY) || [])[1] || ''
export function variantChange(text, c, vehicles = []) {
  const w = variantWord(text), model = String(c?.interestedModel || '').trim()
  if (!w || !model || findModels(w, vehicles).length) return null
  const f = interestFields(`${model} ${w}`, vehicles)
  return f.interestedVariant ? f : null
}
