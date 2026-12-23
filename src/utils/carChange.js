// (v1.0.2943) "มาลีขอเปลี่ยนสีเป็นดำ" / "เปลี่ยนรุ่นมาลีเป็น S05 max" → แก้สี/รุ่นในใบจองที่ยังเปิดอยู่
// ฟังก์ชันล้วน ใช้ทั้ง LINE และ LAMI · ไม่มีใบจอง = คนเรียกไปบันทึกเป็นสี/รุ่นที่สนใจตามเดิม
import { changePlan } from './bookingChange.js'

const NAME = '(?:คุณ\\s*|ลูกค้า\\s*|พี่\\s*|น้อง\\s*)?([ก-๙]{2,20}?(?:\\s[ก-๙]{2,20}?)?|0\\d{8,9}|[A-Za-z]{1,5}-?\\d{3,})'
const WANT = '(?:เขา|แก)?\\s*(?:อยาก|ต้องการ|ขอ|จะ|แจ้ง)*\\s*(?:เปลี่ยน|แก้|ย้าย)(?:ใจ)?'
const COLOR = '(?:สี)?\\s*([ก-๙A-Za-z]{2,20})', MODEL = '((?:DEEPAL\\s*)?[A-Za-z]+\\s?\\d*[A-Za-z]*(?:\\s[A-Za-z0-9+]{2,12}){0,3})'
const HEAD = '^(?:ช่วย|รบกวน|ขอ)?\\s*(?:เปลี่ยน|แก้)\\s*'
const RULES = [
  [new RegExp(`${HEAD}สี\\s*(?:รถ|ใบจอง|จอง|ที่จอง)*\\s*(?:ของ|ให้)?\\s*${NAME}\\s*เป็น\\s*${COLOR}$`), 'color'],
  [new RegExp(`^${NAME}\\s*${WANT}\\s*(?:สี\\s*(?:รถ)?\\s*(?:เป็น|ไป)?|(?:ไป)?เป็น\\s*สี)\\s*${COLOR}$`), 'color'],
  [new RegExp(`${HEAD}(?:รุ่น|รถ)\\s*(?:รถ|ใบจอง|จอง|ที่จอง)*\\s*(?:ของ|ให้)?\\s*${NAME}\\s*เป็น\\s*(?:รุ่น)?\\s*${MODEL}$`, 'i'), 'model'],
  [new RegExp(`^${NAME}\\s*${WANT}\\s*(?:รุ่น|รถ|คัน|ตัว)?\\s*(?:ไป)?\\s*(?:เป็น|เอา)\\s*(?:รุ่น|ตัว)?\\s*${MODEL}$`, 'i'), 'model'],
]
const NOT_NAME = /^(?:ลูกค้า|ใคร|ทุก|รถ|สี|รุ่น|ใบ|จอง|ของ|ที่|ผม|ฉัน|หนู|เรา|เขา|แก|จะ|ขอ|อยาก|ต้องการ|ไม่|เบอร์|ชื่อ|วัน|นัด|ไฟแนนซ์|โปร|ราคา)/
const NOT_COLOR = /^(?:อะไร|ไหน|อื่น|ใหม่|เดิม|แล้ว|ได้|รถ|รุ่น|ไม่)/

/** → { q, color } | { q, model } | null */
export function parseCarChange(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim().replace(/\s*(?:แทน|แล้ว|นะ|ครับ|ค่ะ|คะ|จ้า)+$/, '').trim()
  if (!s || s.length > 70 || /[?？\n]|ใคร|ไหม|มั้ย|กี่|บ้าง|ยังไง|เท่าไหร่|เท่าไร|หรือยัง|ไม่\s*เปลี่ยน/.test(s)) return null
  for (const [re, kind] of RULES) {
    const m = s.match(re)
    if (!m || NOT_NAME.test(m[1])) continue
    const v = m[2].trim()
    if (kind === 'color' ? NOT_COLOR.test(v) : /^(?:line|hot|warm|cold|lead)\b/i.test(v)) continue
    return { q: m[1].trim(), [kind]: v }
  }
  return null
}

/** { patch, text } · patch ว่าง = ตรงอยู่แล้ว */
export function carChangeText(cmd, b, ctx = {}) {
  const p = changePlan({ ...(cmd.color ? { color: cmd.color } : { model: cmd.model }), signed: true }, b, ctx)
  const who = [String(b.custName || '').trim() || 'ลูกค้า', b.bookingNo].filter(Boolean).join(' · ')
  if (!Object.keys(p.patch).length) return { patch: {}, text: `ℹ️ ใบจอง ${who} เป็น${cmd.color ? `สี${b.colorOut}` : ` ${[b.model, b.variant].filter(Boolean).join(' ')} `}อยู่แล้ว` }
  return { patch: p.patch, text: [`🔁 แก้ใบจอง ${who} แล้ว`, ...p.rows, ...p.warn.map(w => `⚠️ ${w}`), SHEET_NOTE].join('\n') }
}
export const SHEET_NOTE = '📌 อย่าลืมแก้ใน Google Sheet ด้วยครับ'
