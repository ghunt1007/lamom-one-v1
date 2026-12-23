// (v1.0.2832) แก้ราคา/ดาวน์/รุ่นของใบจองทีหลัง (ตารางในแอป, ซิงก์ Google Sheet, ฟอร์มแก้ไข)
// เดิม ราคาหรือดาวน์เปลี่ยน → ยอดจัดใหม่ แต่ค่างวดยังเป็นตัวเลขเก่า (เอกสาร/ข้อความลูกค้าผิด)
// ฟังก์ชันล้วน ทดสอบได้
import { bookingRate } from './installment.js'
import { isCashBooking } from './finance.js'
import { isCancelled, isDelivered } from './bookingStatus.js'

const num = v => Number(v) || 0
const money = n => '฿' + Math.round(num(n)).toLocaleString('en-US')

/** b = ใบเดิม, patch = ช่องที่เปลี่ยน → { financeAmount, monthly? } ตามราคา/ดาวน์ใหม่ */
export function reloanPatch(b = {}, patch = {}) {
  const next = { ...b, ...patch }, price = num(next.price)
  // ยอดจัดตอนจองที่รวมส่วนลด/อุปกรณ์/เทิร์นไว้ (ใบที่มาจากใบเสนอ) → คงส่วนต่างเดิม ไม่ให้หายไปกับการแก้ราคา
  const s = b.sale?.loanShift, shift = s != null && Math.abs(num(b.financeAmount) - (num(b.price) - num(b.down) + num(s))) < 1 ? num(s) : 0
  const out = { financeAmount: price ? Math.max(price - num(next.down) + shift, 0) : 0 }
  const months = num(next.installments)
  if (isCashBooking(next) || months <= 0) return out
  const rate = bookingRate(b)
  if (rate == null) return out // ไม่รู้ดอกเบี้ย → ไม่เดาค่างวด
  out.monthly = out.financeAmount > 0 ? Math.round(out.financeAmount * (1 + rate / 100 * months / 12) / months) : 0
  return out
}

const car = b => `${b.brand || ''} ${b.model || ''} ${b.variant || ''}`.toLowerCase().replace(/[^a-z0-9ก-๙]+/g, ' ').trim()
const carName = b => [b.model, b.variant].filter(Boolean).join(' ').trim()
const sameCar = (a, b) => {
  const x = car(a).split(' ').filter(Boolean), y = car(b).split(' ').filter(Boolean)
  return !x.length || !y.length || x.every(t => y.includes(t)) || y.every(t => x.includes(t)) // เติมชื่อรุ่นให้ครบ ไม่ใช่เปลี่ยนรุ่น
}

/**
 * ไฟแนนซ์ผ่านแล้วแต่เปลี่ยนรุ่นหรือขอยอดจัดเพิ่ม → ผลอนุมัติเดิมอาจใช้ไม่ได้
 * คืนข้อความ (ตั้งเตือน) · '' (ผลใหม่มาแล้ว ล้างเตือน) · undefined (ไม่ต้องทำอะไร)
 */
export function finRecheck(b = {}, patch = {}) {
  const next = { ...b, ...patch }
  const changed = k => k in patch && String(patch[k] ?? '').trim() !== String(b[k] ?? '').trim()
  if (b.finRecheck && (changed('finStatus') || changed('approveDate') || changed('financeCo') || isCashBooking(next) || (/เพิ่มดาวน์/.test(b.finRecheck) && num(next.financeAmount) < num(b.financeAmount)))) return '' // เพิ่มดาวน์แล้ว = ยอดจัดลดลง
  if (b.finStatus !== 'ผ่าน' || next.finStatus !== 'ผ่าน' || changed('approveDate') || changed('financeCo')) return undefined
  if (isCashBooking(next) || isCancelled(next) || isDelivered(next) || next.status === 'ตัดตัวเลขรอส่งมอบ') return undefined
  const why = []
  if (!sameCar(b, next)) why.push(`เปลี่ยนรุ่นจาก ${carName(b)} เป็น ${carName(next)}`)
  if (num(b.financeAmount) > 0 && num(next.financeAmount) - num(b.financeAmount) >= 1000) why.push(`ยอดจัดเพิ่มจาก ${money(b.financeAmount)} เป็น ${money(next.financeAmount)}`)
  return why.length ? why.join(' และ') : undefined
}
/** เติมเตือนลงใน patch (คืน patch เดิม) */
export function withFinRecheck(b, patch) {
  const t = finRecheck(b, patch)
  if (t !== undefined) patch.finRecheck = t
  return patch
}
