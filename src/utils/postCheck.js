// (v1.0.3230) ตรวจโพสต์ขายรถก่อนลงเพจ: ราคา/โปร/ส่วนลด/ดอกเบี้ย/วันหมดเขต/สเปก ต้องตรงกับข้อมูลรถและแคมเปญ ณ วันที่โพสต์
// ฟังก์ชันล้วน ทดสอบได้ · เตือนเท่านั้น ไม่ห้ามโพสต์ (คนตัดสินใจ)
import { normalizeProgram, CUSTOMER_TYPES, isActiveOn, matchesCar, carSummary } from './salesPrograms.js'
import { findModels } from './modelQuestions.js'
import { dmy } from './format.js'

const PROMO = /โปร(?!แกรม|ไฟล์)|แคมเปญ|ส่วนลด|ลด\s*(?:สูงสุด)?\s*[\d,]{4,}|แถม|ฟรี(?!\s*ทดลองขับ)|ดอกเบี้ย|ดาวน์\s*0(?!\d)/
const TH_M = ['ม\\.?ค\\.?|มกราคม', 'ก\\.?พ\\.?|กุมภาพันธ์', 'มี\\.?ค\\.?|มีนาคม', 'เม\\.?ย\\.?|เมษายน', 'พ\\.?ค\\.?|พฤษภาคม', 'มิ\\.?ย\\.?|มิถุนายน', 'ก\\.?ค\\.?|กรกฎาคม', 'ส\\.?ค\\.?|สิงหาคม', 'ก\\.?ย\\.?|กันยายน', 'ต\\.?ค\\.?|ตุลาคม', 'พ\\.?ย\\.?|พฤศจิกายน', 'ธ\\.?ค\\.?|ธันวาคม']
const num = s => Number(String(s).replace(/,/g, ''))
const baht = n => Math.round(n).toLocaleString('en-US')

/** วันที่ที่ข้อความบอกว่าโปรถึงเมื่อไหร่ → 'YYYY-MM-DD' ทั้งหมด */
export function endDates(text, postDate) {
  const out = [], months = TH_M.join('|')
  const re = new RegExp(`(?:ถึง|ภายใน|หมดเขต)\\s*(?:วันที่\\s*)?(\\d{1,2})\\s*(?:\\/\\s*(\\d{1,2})(?:\\s*\\/\\s*(\\d{2,4}))?|\\s*(${months})\\s*(\\d{2,4})?)`, 'g')
  for (const m of String(text || '').matchAll(re)) {
    const d = +m[1], mo = m[2] ? +m[2] : TH_M.findIndex(p => new RegExp(`^(?:${p})$`).test(m[4])) + 1
    let y = +(m[3] || m[5] || String(postDate).slice(0, 4))
    if (y < 100) y += y >= 50 ? 2500 : 2000
    if (y > 2400) y -= 543
    if (d >= 1 && d <= 31 && mo >= 1 && mo <= 12) out.push(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
  }
  return out
}

/** → รายการคำเตือน (ว่าง = ไม่พบจุดที่ขัดกับข้อมูลในระบบ) */
// prices = false: ข้อความถึงลูกค้ารายคน (ราคาในใบเสนอราคาต่างจากราคาตั้งได้)
export function checkPost({ text = '', date = '', programs = [], vehicles = [], prices: checkPrice = true } = {}) {
  const t = String(text || ''), warn = []
  if (!t.trim() || !date) return warn
  const models = findModels(t, vehicles)
  const cars = models.map(m => vehicles.find(v => String(v.model).trim() === m)).filter(Boolean)
  const all = programs.filter(p => p && !p.deleted).map(p => normalizeProgram(p)).filter(p => CUSTOMER_TYPES.includes(p.type) && isActiveOn(p, date))
  const short = m => String(m).replace(/\s*\(\d{4}\)\s*$/, '')
  const active = cars.length ? all.filter(p => cars.some(v => matchesCar(p, v.brand, short(v.model)))) : all
  const cash = active.length ? carSummary(active).customerCash || 0 : 0

  for (const d of endDates(t, date)) if (d < date) warn.push(`ข้อความบอกว่าถึง ${dmy(d)} แต่จะโพสต์ ${dmy(date)} (เลยกำหนดแล้ว)`)
  if (PROMO.test(t) && !active.length) warn.push(`ข้อความพูดถึงโปร/ส่วนลด/ของแถม แต่ไม่มีแคมเปญในระบบ${cars.length ? `ของ ${models.map(short).join(', ')} ` : ''}ที่ใช้ได้วันที่ ${dmy(date)}`)
  const off = [...t.matchAll(/(?:ส่วนลด|ลด|คืนเงิน)\s*(?:สูงสุด)?\s*([\d,]{4,})/g)].map(m => num(m[1]))
  if (active.length) for (const n of off) if (n > cash) warn.push(`ส่วนลด ${baht(n)} บาท เกินกว่าที่แคมเปญวันนั้นให้ (${baht(cash)} บาท)`)
  const rates = active.filter(p => p.type === 'finance').flatMap(p => (p.rates || []).map(r => Number(r.rate)))
  for (const m of t.matchAll(/ดอกเบี้ย(?:พิเศษ)?\s*(?:เริ่ม(?:ต้น)?)?\s*(\d+(?:\.\d+)?)\s*%/g)) if (active.length && !rates.includes(Number(m[1]))) warn.push(`ดอกเบี้ย ${m[1]}% ไม่มีในแคมเปญไฟแนนซ์ที่ใช้ได้วันที่ ${dmy(date)}`)
  if (cars.length && checkPrice) {
    const prices = vehicles.filter(v => models.includes(String(v.model).trim())).map(v => Number(v.price)).filter(n => n > 0)
    const stated = [...t.matchAll(/(?<![\d,.])(\d{1,3}(?:,\d{3}){1,2}|\d{6,7})(?![\d,])/g)].map(m => ({ n: num(m[1]), at: m.index }))
      .filter(x => x.n >= 300000 && !/(?:ส่วนลด|ลด|คืนเงิน|ดาวน์|ยอดจัด)\s*(?:สูงสุด)?\s*$/.test(t.slice(0, x.at)))
    for (const { n } of stated) if (!prices.some(p => p === n || (cash && p - cash === n))) warn.push(`ราคา ${baht(n)} บาท ไม่ตรงกับราคา ${models.map(short).join(', ')} ในระบบ (${[...new Set(prices)].sort((a, b) => a - b).map(baht).join(' / ')})`)
  }
  // (v1.0.3233) สเปก: ระยะวิ่ง / แบตเตอรี่ / แรงม้า — เทียบเมื่อพูดถึงรุ่นเดียว (หลายรุ่นแยกไม่ออกว่าเลขของรุ่นไหน)
  const names = [...new Set(models.map(short))]
  if (names.length === 1) {
    const pool = vehicles.filter(v => v && short(v.model) === names[0])
    const check = (re, have, label, unit) => { if (have.length) for (const m of t.matchAll(re)) if (!have.includes(num(m[1]))) warn.push(`${label} ${m[1]} ${unit} ไม่ตรงกับสเปก ${names[0]} ในระบบ (${[...new Set(have)].sort((a, b) => a - b).join(' / ')} ${unit})`) }
    const nums = f => pool.map(v => parseFloat(v[f])).filter(n => n > 0)
    if (!/REEV|รวมน้ำมัน/i.test(t)) check(/(?:วิ่ง(?:ได้)?(?:ไกล)?|ระยะ(?:ทาง)?(?:วิ่ง|ขับขี่)?)\s*(?:สูงสุด|ถึง|กว่า)?\s*(\d[\d,]{2,3})\s*(?:กม|กิโล|km)/gi, nums('range'), 'ระยะวิ่ง', 'กม.')
    check(/(\d{2,3}(?:\.\d+)?)\s*kwh(?!\s*\/)/gi, nums('battery'), 'แบตเตอรี่', 'kWh')
    check(/(\d{2,4})\s*(?:แรงม้า|hp(?![a-z]))/gi, nums('power'), 'กำลัง', 'แรงม้า')
  }
  return [...new Set(warn)]
}

/** "ตรวจโพสต์ <ข้อความ>" (LINE / LAMI) → ข้อความโพสต์ ('' = ไม่ใช่) */
export function postCheckAsk(q) {
  const m = String(q || '').match(/^\s*(?:ช่วย\s*)?(?:ตรวจ|เช็ค|เช็ก)\s*(?:โพสต์|โพส(?!ต์)|แคปชั่น|แคปชัน)\s*(?:นี้)?(?:ให้)?(?:หน่อย)?\s*[:：]?\s+([\s\S]{8,})$/)
  return m ? m[1].trim() : ''
}
export const postCheckReply = (warnings, today) => warnings.length
  ? [`⚠️ ตรวจโพสต์ (เทียบข้อมูลวันที่ ${dmy(today)}) พบ ${warnings.length} จุด`, ...warnings.map(w => '• ' + w), 'แก้แล้วส่งมาตรวจซ้ำได้ครับ'].join('\n')
  : `✅ ตรวจโพสต์ (วันที่ ${dmy(today)}): ไม่พบราคา โปร วันหมดเขต หรือระยะวิ่ง/แบต/แรงม้าที่ขัดกับข้อมูลในระบบ\nℹ️ สเปกอื่น รูป และเงื่อนไขย่อย ยังต้องอ่านเองอีกรอบ`
