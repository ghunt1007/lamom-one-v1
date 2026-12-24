// (v1.0.1069) ถามโปร: "โปรเดือนนี้มีอะไรบ้าง" / "S07 มีโปรอะไร" / "โปรไหนใกล้หมด" / "ดอกเบี้ยพิเศษมีไหม"
// → LAMI ตอบจากแคมเปญที่ใช้ได้วันนี้ทันที (เฉพาะโปรที่บอกลูกค้าได้ ไม่มีมาร์จิ้น/ค่าบริหาร/รางวัล) · ฟังก์ชันล้วน ทดสอบได้
import { normalizeProgram, carSummary, CUSTOMER_TYPES, PROGRAM_TYPES, isActiveOn, matchesCar, sortPrograms, daysLeft, rangeLabel } from './salesPrograms.js'
import { promoLines } from './campaignLeads.js'
import { findModels } from './modelQuestions.js'
import { custAsk } from './custAsk.js'
import { dmy } from './format.js'

const INTENT = /โปร|แคมเปญ|ส่วนลด|ของแถม|แถมอะไร|แถม(?:ไหม|มั้ย)|ฟรีประกัน|ประกัน(?:ชั้น\s*1)?\s*ฟรี|ฟรีดาวน์|ดาวน์\s*0|ดอกเบี้ยพิเศษ|ดอกเบี้ย\s*0|ดอกเบี้ย\s*(?:ต่ำ|ถูก|น้อย)|campaign|promotion/i
const ENDING = /ใกล้หมด|จะหมด|หมดเขต|หมดเมื่อ|วันสุดท้าย|ถึงเมื่อ|ถึงวันไหน/
// คำที่บอกว่าเป็นเรื่องอื่น: สั่งบันทึก / ถามหาลูกค้า / รายได้ของเซลส์
const OTHER = /โทร|นัด|บันทึก|จด |แล้ว|ลูกค้า|ลีด|lead|ใคร|ค่าคอม|รายได้|ยอดขาย|เป้า|รางวัล|มาร์จิ้น|สร้าง|เพิ่มโปร|ตั้งโปร|โปรแกรม|โปรไฟล์|โปรเจ/i

const NEXT_MONTH = /เดือนหน้า|เดือนถัดไป|ปีหน้า|หลังปีใหม่/
// ช่วงของเดือนถัดไป [วันแรก, วันสุดท้าย]
const monthAfter = d => { const [y, m] = d.split('-').map(Number), iso = x => x.toISOString().slice(0, 10); return [iso(new Date(Date.UTC(y, m, 1))), iso(new Date(Date.UTC(y, m + 1, 0)))] }

export function maybePromoQuestion(q) {
  const s = String(q || '')
  // (v1.0.1108) "มีโปรอะไรให้ลูกค้า S05 บ้าง" — "ให้ลูกค้า" ไม่ได้แปลว่าถามหาลูกค้า
  const t = s.replace(/(?:ให้|สำหรับ|แก่|บอก|เสนอ)\s*ลูกค้า/g, ' ')
  if (/^(?!ลูกค้า|ใคร|เรา|มี|ทีม)[^\s\d]{2,20}?\s*(?:อยาก)?(?:ขอ|ได้)\s*ของแถม\s*(?:เพิ่ม|อีก)/.test(s.trim())) return false // (v1.0.2885) ลูกค้าขอของแถมเพิ่ม = จดไว้
  return s.length >= 3 && s.length <= 80 && INTENT.test(t) && !OTHER.test(t) && !/ไม่(?:เอา|รับ)\s*ของแถม.*(?:แทน|ส่วนลด|ลด)/.test(t)
}

export function parsePromoSpec(q, vehicles = []) {
  if (!maybePromoQuestion(q) || custAsk(q)) return null // (v1.0.2873) "วิภาได้ส่วนลดเท่าไหร่" = ถามเรื่องลูกค้า
  const s = String(q).trim().replace(/[?？]+$/, '')
  const model = findModels(s, vehicles)[0] || ''
  const brand = model ? String(vehicles.find(v => v && String(v.model).trim() === model)?.brand || '') : ''
  return { model, brand, ending: ENDING.test(s), ...(NEXT_MONTH.test(s) ? { nextMonth: true } : {}), finance: /ดอกเบี้ย|ไฟแนนซ์/.test(s), ...(/ดอกเบี้ย\s*(?:ต่ำ|ถูก|น้อย)/.test(s) ? { lowest: true } : {}) }
}

const baht = n => Math.round(n).toLocaleString('en-US')
const leftText = n => n == null ? '' : n === 0 ? 'ถึงวันนี้วันสุดท้าย' : `เหลือ ${n} วัน`
// บรรทัดสั้นของโปร 1 รายการ (ไม่มีข้อมูลภายใน)
function line(p, today) {
  const bits = []
  if (p.type === 'finance') {
    const r = (p.rates || []).slice().sort((a, b) => a.rate - b.rate)[0]
    if (r) bits.push(`ดอกเบี้ย ${r.rate}% ดาวน์ ${r.down}% ${r.months} งวด`)
    if (p.financeCo) bits.push(p.financeCo)
  } else if (p.amount) bits.push(`ลด ${baht(p.amount)} บาท`)
  if (p.gift) bits.push(`แถม ${p.gift}`)
  const car = [p.brand, p.models?.length ? p.models.join('/') : 'ทุกรุ่น'].filter(Boolean).join(' ')
  const left = daysLeft(p, today)
  return `${PROGRAM_TYPES[p.type]?.icon || '🎁'} ${p.title || PROGRAM_TYPES[p.type]?.short || 'โปร'} · ${car}${bits.length ? ' · ' + bits.join(' · ') : ''} · ${left != null && left <= 7 ? '⏳ ' + leftText(left) : rangeLabel(p)}`
}

export function promoAnswer({ programs = [], spec, today }) {
  const short = spec.model.replace(/\s*\(\d{4}\)\s*$/, '')
  const [nf, nt] = spec.nextMonth ? monthAfter(today) : ['', ''] // (v1.0.2969) โปรที่ใส่ไว้ล่วงหน้า/ยาวข้ามเดือน (ไม่มีวันหมด = ไม่นับ เพราะยังไม่ยืนยัน)
  let list = sortPrograms(programs.filter(p => p && CUSTOMER_TYPES.includes(p.type) && (nf ? !p.deleted && p.status !== 'draft' && p.dateFrom && p.dateTo && p.dateTo >= nf && p.dateFrom <= nt : isActiveOn(p, today))))
  if (spec.model) list = list.filter(p => matchesCar(p, spec.brand, short))
  if (spec.finance) list = list.filter(p => p.type === 'finance')
  // (v1.0.1629) "ดอกเบี้ยถูกสุดรุ่นไหน" → เรียงอัตราต่ำสุดก่อน
  if (spec.lowest) { const mr = p => Math.min(...(p.rates || []).map(r => Number(r.rate)).filter(Number.isFinite), 99); list = list.slice().sort((a, b) => mr(a) - mr(b)) }
  if (spec.ending) list = list.filter(p => { const n = daysLeft(p, today); return n != null && n <= 7 }).sort((a, b) => daysLeft(a, today) - daysLeft(b, today))
  const what = `${spec.finance ? 'ดอกเบี้ยพิเศษ' : 'โปร'}${short ? ' ' + short + ' ' : ''}${spec.ending ? 'ที่จะหมดใน 7 วัน' : nf ? `ของเดือนหน้า (${dmy(nf).slice(3)})` : 'ที่ใช้ได้วันนี้'}`
  if (nf && !list.length) return { text: `🎁 ยังไม่มี${what} ในระบบ\nได้โปสเตอร์/ประกาศมาเมื่อไหร่ โยนให้ AI อ่านได้เลย ระบบตั้งวันเริ่มให้เอง\n⚠️ อย่าเพิ่งบอกลูกค้าว่าโปรเดือนนี้ใช้ต่อได้`, copy: '', next: ['โปรเดือนนี้มีอะไรบ้าง', 'โปรไหนใกล้หมด'] }
  if (!list.length) {
    return { text: `🎁 ไม่พบ${what}\nℹ️ ดูหรือเพิ่มแคมเปญได้ที่หน้า "แคมเปญ & อัตรา"`, copy: '', next: [...(spec.ending || spec.finance || short ? ['โปรเดือนนี้มีอะไรบ้าง'] : []), ...(short ? [`ราคา ${short} เท่าไหร่`] : [])] }
  }
  const lines = [`🎁 ${what} ${list.length} รายการ${spec.lowest ? ' · เรียงดอกเบี้ยต่ำสุดก่อน' : ''}`]
  list.slice(0, 8).forEach(p => lines.push('• ' + line(p, today)))
  if (list.length > 8) lines.push(`… และอีก ${list.length - 8} รายการ`)
  let copy = ''
  if (short) {
    const sum = promoLines(list)
    if (sum.length && !nf) {
      lines.push('👉 รวมที่ลูกค้าได้: ' + sum.join(' · '))
      const lefts = list.map(p => daysLeft(p, today)).filter(n => n != null && n >= 0)
      const left = lefts.length ? Math.min(...lefts) : null
      copy = [`โปรพิเศษ ${short} ตอนนี้${left != null && left <= 7 ? ` (${leftText(left)})` : ''}`, ...sum.map(x => '• ' + x), 'สนใจนัดดูรถหรือให้คำนวณค่างวดให้ ทักกลับได้เลยค่ะ/ครับ'].join('\n')
    }
  }
  lines.push('ℹ️ เงื่อนไขเต็มดูที่หน้าแคมเปญ ตรวจก่อนยืนยันกับลูกค้า')
  const models = [...new Set(list.flatMap(p => p.models || []))].filter(m => m && m !== short)
  const next = short
    ? [`ผ่อน ${short} เดือนละเท่าไหร่`, `${short} มีสีอะไรพร้อมขาย`]
    : [...(spec.ending ? [] : ['โปรไหนใกล้หมด']), ...models.slice(0, 2).map(m => `${m} มีโปรอะไร`)]
  return { text: lines.join('\n'), copy, next }
}

// (v1.0.1319) คำสั่ง LINE "โปร" / "โปร S07" / "โปรใกล้หมด" / "โปร ดอกเบี้ย" → spec สำหรับ promoAnswer
// ไม่ต้องรู้รายชื่อรุ่น: matchesCar จับคู่แบบคำบางส่วนอยู่แล้ว (S07 ตรงกับ "Deepal S07")
export function promoLineSpec(q) {
  const s = String(q || '').trim()
  const ending = ENDING.test(s)
  const finance = /ดอกเบี้ย|ไฟแนนซ์/.test(s)
  const model = s.replace(new RegExp(ENDING.source, 'g'), ' ')
    .replace(/ดอกเบี้ย(?:พิเศษ)?|ไฟแนนซ์|เดือนนี้|เดือนหน้า|เดือนถัดไป|ปีหน้า|หลังปีใหม่|วันนี้|ทั้งหมด|มีอะไร(?:บ้าง)?|อะไรบ้าง|รุ่น/g, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 30)
  return { model, brand: '', ending, finance, ...(NEXT_MONTH.test(s) ? { nextMonth: true } : {}) }
}

// ข้อความตอบใน LINE: คำตอบเดียวกับ LAMI + ข้อความพร้อมส่งลูกค้า (ถ้าระบุรุ่น)
export function promoLineAnswer(programs, q, today) {
  const r = promoAnswer({ programs, spec: promoLineSpec(q), today })
  return r.copy ? `${r.text}\n\n📋 ข้อความส่งลูกค้า (คัดลอกได้):\n${r.copy}` : r.text
}

// (v1.0.2942) ถามราคา/ค่างวดของรุ่น → บอกแคมเปญลูกค้าที่ใช้ได้วันนี้ด้วย (ไม่หักให้เอง เพราะบางโปรใช้ร่วมกันไม่ได้)
export function carPromo(programs = [], { car = '', price = 0, today = '' } = {}) { // car = ชื่อเต็มจาก carLabel "Deepal S07 (2026) Pro"
  const short = String(car || '').replace(/\s*\((?:\d{4}|รุ่นเริ่มต้น)\)/g, '').trim()
  if (!short) return { text: '', cash: 0 }
  const list = programs.filter(p => p && !p.deleted).map(p => normalizeProgram(p)).filter(p => CUSTOMER_TYPES.includes(p.type) && isActiveOn(p, today) && matchesCar(p, short, short))
  const sum = promoLines(list)
  if (!sum.length) return { text: '', cash: 0 }
  const cash = carSummary(list).customerCash || 0, until = list.map(p => p.dateTo).filter(Boolean).sort()[0] || ''
  return { cash, text: `🎁 แคมเปญวันนี้: ${sum.join(' · ')}${until ? ` (ถึง ${dmy(until)})` : ''}${cash && price > cash ? `\n💰 ${list.filter(p => p.type !== 'finance' && p.amount > 0).length > 1 ? 'ถ้าใช้ร่วมกันได้ทั้งหมด เหลือ' : 'หักส่วนลดแล้วเหลือ'} ฿${Math.round(price - cash).toLocaleString('en-US')}` : ''}` }
}
