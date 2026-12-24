// (v1.0.2969) "ถ้ามาลีดาวน์เพิ่มอีกแสน งวดเหลือเท่าไหร่" · "มาลีเปลี่ยนเป็น 72 งวด ผ่อนเท่าไหร่" · "ลดมาลีอีก 20000 งวดเหลือเท่าไหร่"
// คิดต่อจากใบจอง/ใบเสนอล่าสุดของลูกค้าคนนั้น แล้วเทียบเดิม → ใหม่ · ใช้ทั้ง LAMI และ LINE · ฟังก์ชันล้วน
import { bookingRate, quoteRate, isCashQuote } from './installment.js'
import { isCashBooking } from './finance.js'
import { dmy } from './format.js'

const n = v => Number(v) || 0
const baht = v => '฿' + Math.round(n(v)).toLocaleString('en-US')
const day = v => String(v || '').slice(0, 10)
const NAME = '(?:คุณ|ลูกค้า)?\\s*([ก-๙][ก-๙.]{1,24}?)'
const AMT = '([\\d,.]*\\s*(?:ล้าน|แสน|หมื่น|พัน|k)|[\\d,]{3,}(?:\\.\\d+)?)\\s*(?:บาท|นึง|หนึ่ง)?'
const WILL = '(?:จะ|ขอ|อยาก|ต้องการ|วาง|จ่าย|เปลี่ยน|\\s)*'
const PAY = '(?:.{0,12}?(?:งวด|ผ่อน|เดือนละ|ต่อเดือน)).{0,12}?(?:เท่าไหร่|เท่าไร|เท่าไหร|กี่บาท|เหลือ|ลดลง)(?:เท่าไหร่|เท่าไร|กี่บาท|\\s)*'
const NOT = /^(?:ใคร|ผม|ฉัน|หนู|เรา|รถ|ราคา|ดาวน์|งวด|ผ่อน|ถ้า|ลอง|คิด|เพิ่ม|ลด|ไม่|ยัง|ลูกค้า|เงิน|ค่า|รุ่น)/
const amount = t => { const m = String(t).replace(/,/g, '').match(/(\d+(?:\.\d+)?)?\s*(ล้าน|แสน|หมื่น|พัน|k)?/i); return Math.round((m[1] ? Number(m[1]) : 1) * ({ ล้าน: 1e6, แสน: 1e5, หมื่น: 1e4, พัน: 1e3, k: 1e3, K: 1e3 }[m[2]] || 1)) }
const RULES = [
  [new RegExp(`^${NAME}\\s*${WILL}(?:เพิ่ม\\s*(?:เงิน)?ดาวน์|(?:เงิน)?ดาวน์\\s*เพิ่ม)\\s*(?:อีก)?\\s*${AMT}${PAY}$`), m => ({ q: m[1], down: amount(m[2]) })],
  [new RegExp(`^(?:เพิ่ม\\s*(?:เงิน)?ดาวน์|(?:เงิน)?ดาวน์\\s*เพิ่ม)\\s*(?:ให้)?\\s*${NAME}\\s*(?:อีก)?\\s*${AMT}${PAY}$`), m => ({ q: m[1], down: amount(m[2]) })],
  [new RegExp(`^${NAME}\\s*${WILL}(?:ลด\\s*(?:เงิน)?ดาวน์|(?:เงิน)?ดาวน์\\s*(?:ลด|น้อย)(?:ลง)?)\\s*(?:ลง|อีก|\\s)*${AMT}${PAY}$`), m => ({ q: m[1], down: -amount(m[2]) })],
  [new RegExp(`^${NAME}\\s*${WILL}(?:ลดราคา|ส่วนลด|ลด)\\s*(?:ให้|เพิ่ม|อีก|ได้|\\s)*${AMT}${PAY}$`), m => ({ q: m[1], cut: amount(m[2]) })],
  [new RegExp(`^(?:ลดราคา|ลด)(?:ให้)?\\s*${NAME}\\s*(?:เพิ่ม|อีก|\\s)*${AMT}${PAY}$`), m => ({ q: m[1], cut: amount(m[2]) })],
  [new RegExp(`^${NAME}\\s*${WILL}(?:เปลี่ยน(?:เป็น)?|ยืด(?:เป็น)?|ขยาย(?:เป็น)?|ลด(?:เหลือ|เป็น)|เป็น)\\s*(?:ผ่อน)?\\s*(\\d{2})\\s*(?:งวด|เดือน)\\s*(?:แทน|ล่ะ|\\s)*(?:จะ)?\\s*(?:ผ่อน|ค่างวด|งวดละ|เดือนละ|จ่าย|เหลือ|\\s)*(?:เท่าไหร่|เท่าไร|กี่บาท)$`), m => ({ q: m[1], months: Number(m[2]) })],
]
/** → { q: ชื่อ, down?: +/-, cut?: ลดราคาเพิ่ม, months? } หรือ null */
export function parsePayChange(t = '') {
  const s = String(t).replace(/\s+/g, ' ').trim().replace(/^(?:ถ้า(?:หาก)?|สมมติ(?:ว่า)?|ลองคิด(?:ว่า)?|หาก)\s*/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|บ้าง|[?？])+$/, '')
  if (!s || s.length > 90) return null
  for (const [re, f] of RULES) {
    const m = s.match(re)
    if (!m || NOT.test(m[1])) continue
    const r = f(m)
    if (r.months ? r.months >= 12 && r.months <= 96 : Math.abs(r.down || r.cut) >= 1000) return r
  }
  return null
}

const monthlyOf = (loan, months, rate) => Math.round(loan * (1 + rate / 100 * months / 12) / months)
const GONE = ['ถอนจอง', 'ยกเลิก', 'ส่งมอบแล้ว']
/** ฐานที่ใช้คิด: ใบจองที่ยังไม่ส่งมอบก่อน ไม่มีค่อยใช้ใบเสนอล่าสุด → { src, price, down, loan, months, rate, monthly } */
export function payBase({ b, quotes = [] } = {}) {
  if (b && !b.deleted && !GONE.includes(b.status) && !isCashBooking(b) && n(b.price) && n(b.installments) && bookingRate(b) != null) {
    const loan = n(b.financeAmount) || n(b.price) - n(b.down)
    return { src: 'ใบจอง', price: n(b.price), down: n(b.down), loan, months: n(b.installments), rate: bookingRate(b), monthly: n(b.monthly) || monthlyOf(loan, n(b.installments), bookingRate(b)), booked: true }
  }
  const q = quotes.filter(x => x && !x.deleted && x.status !== 'rejected' && !isCashQuote(x) && n(x.finalPrice) && n(x.term) && quoteRate(x) != null).sort((x, y) => day(y.createdDate).localeCompare(day(x.createdDate)))[0]
  if (!q) return null
  const rate = quoteRate(q), loan = n(q.finalPrice) - n(q.downPayment)
  return { src: `ใบเสนอราคา${day(q.createdDate) ? ' ' + dmy(day(q.createdDate)) : ''}`, price: n(q.finalPrice), down: n(q.downPayment), loan, months: n(q.term), rate, monthly: n(q.monthlyPayment) || monthlyOf(loan, n(q.term), rate) }
}

/** คำตอบเทียบเดิม → ใหม่ · ไม่มีฐานให้คิด = บอกวิธี */
export function payChangeAnswer(ch, { name = '', b, quotes } = {}) {
  const base = payBase({ b, quotes }), who = name || ch.q
  if (!base) return { text: `🤔 ${who} ยังไม่มีใบเสนอหรือใบจองแบบผ่อนให้คิดต่อ\nถามแบบบอกยอดเต็มได้เลย เช่น "${ch.q} ดาวน์ 200000 ผ่อนเท่าไหร่"` }
  const down = base.down + (ch.down || 0), price = base.price - (ch.cut || 0), months = ch.months || base.months
  if (down < 0 || price <= 0 || down >= price) return { text: `🤔 คิดไม่ได้ครับ ยอดเดิม: ราคา ${baht(base.price)} · ดาวน์ ${baht(base.down)}` }
  // ขยับจากยอดจัดเดิม (ยอดจัดอาจรวมของแต่ง/รถเทิร์นไว้แล้ว)
  const loan = Math.max(base.loan - (ch.down || 0) - (ch.cut || 0), 0), nx = { loan, monthly: monthlyOf(loan, months, base.rate) }, diff = base.monthly - nx.monthly
  const row = (l, x, y) => `${l} ${x === y ? x : `${x} → ${y}`}`
  const lines = [
    `🧮 ${who} ผ่อนเดือนละ ${baht(nx.monthly)}${diff ? ` (${diff > 0 ? 'ลดลง' : 'เพิ่มขึ้น'} ${baht(Math.abs(diff))} จากเดิม ${baht(base.monthly)})` : ' (เท่าเดิม)'}`,
    `• ${row('ราคา', baht(base.price), baht(price))}`, `• ${row('ดาวน์', baht(base.down), baht(down))}${price ? ` (${Math.round(down / price * 100)}%)` : ''}`,
    `• ${row('ยอดจัด', baht(base.loan), baht(nx.loan))}`, `• ${row('งวด', String(base.months), String(months))} · ดอกเบี้ย ${base.rate}%`,
    `ℹ️ คิดจาก${base.src} · ยังไม่ได้แก้ในระบบ${ch.months ? ' · ดอกเบี้ยอาจเปลี่ยนตามจำนวนงวด' : ''}${ch.cut ? ' · ส่วนลดต้องได้อนุมัติก่อน' : ''}`,
  ]
  const copy = `${ch.months ? `ถ้าผ่อน ${months} งวด` : ch.cut ? `ถ้าราคา ${baht(price)}` : `ถ้าดาวน์ ${baht(down)}`} จะผ่อนเดือนละประมาณ ${baht(nx.monthly)} (${months} งวด)${diff > 0 ? ` ลดลงเดือนละ ${baht(diff)}` : ''}\nตัวเลขเป็นประมาณการ ยอดจริงตามที่ไฟแนนซ์อนุมัติ`
  const edit = base.booked ? '' : `แก้ใบเสนอ ${ch.q} ${ch.months ? `${months} งวด` : ch.cut ? `ลดเพิ่ม ${ch.cut}` : `ดาวน์ ${down}`}`
  return { text: lines.join('\n'), copy, next: edit ? [edit] : [] }
}
