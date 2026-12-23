// ขั้นต่อไปของใบจองตามสถานะ + อายุใบจอง + วันส่งมอบ — ให้เซลส์เปิดใบจองแล้วรู้ทันทีว่าต้องทำอะไรต่อ
// ฟังก์ชันล้วน ไม่แตะฐานข้อมูล · คืน { text, tone } (tone = danger | warning | info) หรือ null ถ้าจบแล้ว
import { isCashBooking } from './finance.js'

const DAY = 86400000
const dayDiff = (from, to) => {
  const a = Date.parse(String(from || '').slice(0, 10) + 'T00:00:00Z'), b = Date.parse(String(to || '').slice(0, 10) + 'T00:00:00Z')
  return isNaN(a) || isNaN(b) ? null : Math.round((b - a) / DAY)
}

// (v1.0.2844) สถานะยัง "ยอดจองคงค้าง" แต่รู้แล้วว่าซื้อสด/ยื่นไฟแนนซ์ถึงไหน → บอกขั้นต่อไปจริง
// เดิมถาม "ซื้อสดหรือไฟแนนซ์" ทั้งที่ไฟแนนซ์ผ่านแล้วหรือเป็นใบซื้อสด
function stuck(b, today = '') {
  const f = String(b.finStatus || '').trim(), co = b.financeCo ? ` ${b.financeCo} ` : ''
  const mk = (tone, text, act) => () => ({ step: { tone, text }, act })
  if (isCashBooking(b)) return mk('warning', 'ลูกค้าซื้อสด — นัดชำระส่วนที่เหลือ แล้วเปลี่ยนสถานะเป็น "ซื้อสดรอเบิกรถ"', { key: 'edit', label: '✏️ เปลี่ยนสถานะ' })
  const sign = String(b.signDate || '').slice(0, 10)
  if (f === 'ผ่าน' && /^\d{4}-\d{2}-\d{2}$/.test(sign) && (!today || sign <= today)) return mk('warning', `เซ็นสัญญาไฟแนนซ์${co.trimEnd()} แล้ว — เปลี่ยนสถานะเป็น "ผ่านไฟแนนซ์รอเบิก" แล้วเตรียมรถ`, { key: 'edit', label: '✏️ เปลี่ยนสถานะ' })
  if (f === 'ผ่าน') return mk('warning', `ไฟแนนซ์${co}ผ่านแล้ว — นัดเซ็นสัญญา แล้วเปลี่ยนสถานะเป็น "ผ่านไฟแนนซ์รอเบิก"`, { key: 'print:contract', label: '📜 พิมพ์สัญญา' })
  if (f === 'ไม่ผ่าน') return mk('danger', `ไฟแนนซ์${co}ไม่ผ่าน — ยื่นเจ้าอื่น เพิ่มดาวน์ หรือหาผู้ค้ำ`, { key: 'finance', label: '🏦 ยื่นไฟแนนซ์ใหม่' })
  if (['รอเซ็นต์', 'รอเซ็นสัญญา'].includes(f)) return mk('warning', `ไฟแนนซ์${co}รอเซ็นสัญญา — นัดวันเซ็นกับลูกค้า`, { key: 'print:contract', label: '📜 พิมพ์สัญญา' })
  if (['รอผล', 'รอโยกหัว'].includes(f)) return age => ({ step: age > 7 ? { tone: 'warning', text: `รอผลไฟแนนซ์${co.trimEnd()} จองมา ${age} วันแล้ว — โทรตามผล หรือเตรียมยื่นเจ้าอื่นสำรอง` } : { tone: 'info', text: `ติดตามผลไฟแนนซ์${co.trimEnd()}` }, act: null })
  if (f === 'รอส่ง') return mk('warning', `ยังไม่ส่งเคสไฟแนนซ์${co.trimEnd()} — เก็บเอกสารให้ครบแล้วยื่น`, { key: 'finance', label: '🏦 ยื่นไฟแนนซ์' })
  return null
}

export function bookingNextStep(b, today) {
  if (!b) return null
  const st = b.status || ''
  if (['ส่งมอบแล้ว', 'ถอนจอง', 'ยกเลิก'].includes(st)) return null
  const age = dayDiff(b.bookingDate, today)
  const toDelivery = dayDiff(today, b.deliveryDate)
  const fin = b.financeCo ? `ไฟแนนซ์ ${b.financeCo}` : 'ไฟแนนซ์'
  if (toDelivery != null && toDelivery < 0) return { tone: 'danger', text: `เลยกำหนดส่งมอบมา ${-toDelivery} วัน — โทรแจ้งลูกค้าและนัดวันส่งมอบใหม่` }
  if (b.finRecheck) return { tone: 'warning', text: b.finRecheck.includes(' — ') ? b.finRecheck : `${b.finRecheck} หลังไฟแนนซ์ผ่านแล้ว — แจ้งไฟแนนซ์ยืนยันอีกครั้งก่อนเซ็นสัญญา` }
  switch (st) {
    case 'ตัดตัวเลขรอส่งมอบ':
    case 'รอส่งมอบ':
      if (toDelivery != null && toDelivery <= 3) return { tone: 'warning', text: toDelivery === 0 ? 'ส่งมอบวันนี้ — เช็ก PDI เอกสาร และป้ายแดงให้พร้อม' : `ส่งมอบในอีก ${toDelivery} วัน — เตรียม PDI เอกสาร และป้ายแดง` }
      return { tone: 'info', text: b.deliveryDate ? 'นัด PDI ล่วงหน้า และยืนยันวันส่งมอบกับลูกค้า' : 'ยังไม่มีวันส่งมอบ — นัดวันกับลูกค้าแล้วใส่ในใบจอง' }
    case 'รอผลไฟแนนซ์':
      return age > 7 ? { tone: 'warning', text: `รอผล${fin} มา ${age} วันแล้ว — โทรตามผล หรือเตรียมยื่นเจ้าอื่นสำรอง` } : { tone: 'info', text: `ติดตามผลกับ${fin} และแจ้งลูกค้าเป็นระยะ` }
    case 'จัดไฟแนนซ์ก่อนจอง':
      return { tone: 'info', text: 'รวบรวมเอกสารลูกค้าให้ครบ แล้วยื่นไฟแนนซ์' }
    case 'ผ่านไฟแนนซ์รอจอง':
      return { tone: 'warning', text: 'ไฟแนนซ์ผ่านแล้ว — แจ้งลูกค้า นัดวางเงินจองและทำสัญญา' }
    case 'ผ่านไฟแนนซ์รอเบิก':
    case 'ซื้อสดรอเบิกรถ':
      return { tone: 'info', text: b.vin ? 'เบิกรถคันนี้ แล้วนัด PDI และวันส่งมอบ' : 'ยังไม่ผูกเลขตัวถัง — เลือกรถจากสต็อกหรือสั่งรถ' }
    case 'ได้รถแล้วรอสั่งแต่ง':
      return { tone: 'warning', text: 'รถมาแล้ว — สั่งแต่ง/ติดอุปกรณ์ให้ครบ แล้วนัด PDI และวันส่งมอบกับลูกค้า' }
    case 'รอรถ':
      return age > 30 ? { tone: 'warning', text: `รอรถมา ${age} วัน — เช็กวันรถเข้ากับโรงงาน แล้วอัปเดตลูกค้า` } : { tone: 'info', text: 'เช็กวันรถเข้า แล้วอัปเดตลูกค้าเป็นระยะ' }
    case 'ยอดจองคงค้าง':
      if (stuck(b, today)) return stuck(b, today)(age).step
      return { tone: age > 14 ? 'warning' : 'info', text: `${age > 14 ? `ค้างมา ${age} วัน — ` : ''}ถามลูกค้าว่าซื้อสดหรือไฟแนนซ์ แล้วเปลี่ยนสถานะให้เดินต่อ` }
    default:
      return null
  }
}

// (2026-11-02) ปุ่มเดียวทำขั้นต่อไปได้เลย — คืน { key, label } หรือ null
// key: 'print:<ฟอร์ม>' พิมพ์เอกสารจากใบจอง · 'finance' ยื่นไฟแนนซ์ · 'edit' เปิดแก้ใบจอง (ใส่วัน/เลือกรถ)
export function bookingNextAction(b, today) {
  const step = bookingNextStep(b, today)
  if (!step) return null
  const st = b.status || ''
  const toDelivery = dayDiff(today, b.deliveryDate)
  if (toDelivery != null && toDelivery < 0) return { key: 'edit', label: '📅 นัดวันส่งมอบใหม่' }
  if (b.finRecheck?.includes('แก้ช่องบริษัทไฟแนนซ์')) return { key: 'edit', label: '✏️ เลือกไฟแนนซ์' } // (v1.0.2838)
  if (b.finRecheck) return b.finRecheck.includes('เพิ่มดาวน์') ? { key: 'edit', label: '✏️ แก้เงินดาวน์' } : { key: 'finok', label: '✅ ไฟแนนซ์ยืนยันแล้ว' }
  switch (st) {
    case 'ตัดตัวเลขรอส่งมอบ':
    case 'รอส่งมอบ':
      if (!b.deliveryDate) return { key: 'edit', label: '📅 ใส่วันส่งมอบ' }
      return toDelivery <= 3 ? { key: 'print:delivery', label: '🚗 พิมพ์ใบส่งมอบ' } : { key: 'print:expense', label: '💵 พิมพ์แจ้งค่าใช้จ่าย' }
    case 'จัดไฟแนนซ์ก่อนจอง':
      return { key: 'finance', label: '🏦 ยื่นไฟแนนซ์' }
    case 'ผ่านไฟแนนซ์รอจอง':
      return { key: 'print:contract', label: '📜 พิมพ์สัญญา' }
    case 'ผ่านไฟแนนซ์รอเบิก':
    case 'ซื้อสดรอเบิกรถ':
      return b.vin ? { key: 'print:joborder', label: '🎨 พิมพ์ใบสั่งแต่ง' } : { key: 'edit', label: '🚗 ใส่เลขตัวถัง' }
    case 'ได้รถแล้วรอสั่งแต่ง':
      return { key: 'print:joborder', label: '🎨 พิมพ์ใบสั่งแต่ง' }
    case 'ยอดจองคงค้าง':
      if (stuck(b, today)) return stuck(b, today)().act
      return { key: 'edit', label: '✏️ เลือกซื้อสด/ไฟแนนซ์' }
    default:
      return null
  }
}
