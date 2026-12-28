// (v1.0.3272) "ลูกค้าที่ดาวน์น้อย" / "ใครดาวน์เยอะสุด" / "ลูกค้าที่จ่ายสด" → ใบจองที่ยังไม่ส่งมอบ เรียงตามดาวน์จริงในใบจอง · ฟังก์ชันล้วน
import { isOpenBooking } from './bookingStatus.js'
import { isCashBooking } from './finance.js'
import { carOf } from './carLabel.js'

const num = v => Number(v) || 0
const baht = n => '฿' + Math.round(n).toLocaleString('en-US')

export function downRankAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:บ้าง|มั้ย|ไหม)$/, '').trim()
  if (!s || s.length > 50 || !/^(?:ลูกค้า|ใคร|ใบจอง|มีใคร|คนไหน)/.test(s) || /เฉลี่ย|เมื่อ(?:วาน|ไหร่)|ยังไม่|โทร|นัด|รุ่น|โปร|แคมเปญ|อยาก|ถาม|สนใจ/.test(s)) return null
  const W = '^(?:ลูกค้า|ใคร|ใบจอง|มีใคร|คนไหน)\\s*(?:ที่|คนไหน|ไหน)?\\s*(?:จอง|วาง|จ่าย)?\\s*(?:เงิน)?\\s*'
  if (new RegExp(W + 'ดาวน์\\s*(?:น้อย|ต่ำ)\\s*(?:ๆ|ที่?สุด|สุด)?$').test(s)) return 'low'
  if (new RegExp(W + 'ดาวน์\\s*(?:เยอะ|มาก|สูง)\\s*(?:ๆ|ที่?สุด|สุด)?$').test(s)) return 'high'
  if (new RegExp(W + '(?:ไม่(?:ต้อง|ได้)?\\s*(?:วาง|จ่าย|มี)?\\s*(?:เงิน)?\\s*ดาวน์|ดาวน์\\s*(?:0|ศูนย์)\\s*(?:บาท|%)?|ฟรีดาวน์)$').test(s)) return 'zero'
  if (/^(?:ลูกค้า|ใคร|ใบจอง|มีใคร|คนไหน)\s*(?:ที่|ไหน)?\s*(?:จะ)?\s*(?:จ่าย|ซื้อ|ออก)?\s*(?:รถ)?\s*(?:เป็น)?\s*(?:เงิน)?สด$/.test(s)) return 'cash'
  return null
}

export function downRankAnswer(bookings = [], { rank = 'low', max = 10 } = {}) {
  const open = bookings.filter(b => b && !b.deleted && isOpenBooking(b)), cash = open.filter(isCashBooking), loan = open.filter(b => !isCashBooking(b))
  const row = b => `• ${b.custName || 'ลูกค้า'}${carOf(b) ? ' · ' + carOf(b) : ''}`, who = b => b.salesName ? ` · 👤 ${b.salesName}` : ''
  if (rank === 'cash') return cash.length
    ? { n: cash.length, text: [`💵 ใบจองที่ซื้อสด ยังไม่ส่งมอบ ${cash.length} ใบ`, ...cash.slice(0, max).map(b => `${row(b)}${num(b.price) ? ` · ${baht(num(b.price))}` : ''} · ${b.status || '-'}${who(b)}`), ...(cash.length > max ? [`…และอีก ${cash.length - max} ใบ`] : [])].join('\n') }
    : { n: 0, text: '💵 ยังไม่มีใบจองซื้อสดที่รอส่งมอบ' }
  const filled = loan.filter(b => num(b.down) > 0), blank = loan.length - filled.length
  const note = blank ? [`ℹ️ อีก ${blank} ใบยังไม่ได้กรอกเงินดาวน์ จึงไม่รู้ว่าดาวน์เท่าไหร่`] : []
  // ใบจองเก็บ "ไม่กรอก" กับ "0" แยกกันไม่ได้ทุกใบ → นับดาวน์ 0 เฉพาะใบที่พิมพ์ 0 ไว้จริง
  if (rank === 'zero') {
    const z = loan.filter(b => b.down === 0 || String(b.down ?? '').trim() === '0'), rest = blank - z.length
    return { n: z.length, text: [z.length ? `🆓 ใบจองที่ดาวน์ 0 บาท ${z.length} ใบ` : '🆓 ยังไม่มีใบจองที่ระบุดาวน์ 0 บาท', ...z.slice(0, max).map(b => row(b) + who(b)), ...(rest > 0 ? [`ℹ️ อีก ${rest} ใบเว้นช่องเงินดาวน์ว่างไว้`] : [])].join('\n') }
  }
  if (!filled.length) return { n: 0, text: ['💰 ยังไม่มีใบจองผ่อนที่กรอกเงินดาวน์', ...note].join('\n') }
  const pct = b => num(b.price) > 0 ? num(b.down) / num(b.price) * 100 : null
  const key = b => pct(b) ?? (rank === 'low' ? Infinity : -1)
  const list = [...filled].sort((a, b) => (rank === 'low' ? 1 : -1) * (key(a) - key(b)) || (rank === 'low' ? 1 : -1) * (num(a.down) - num(b.down)))
  return { n: list.length, text: [`💰 ใบจองที่ดาวน์${rank === 'low' ? 'น้อย' : 'เยอะ'}ที่สุด (ยังไม่ส่งมอบ เทียบกับราคารถ)`,
    ...list.slice(0, max).map(b => `${row(b)} · ดาวน์ ${baht(num(b.down))}${pct(b) == null ? '' : ` (${Math.round(pct(b))}%)`}${who(b)}`), ...note,
    ...(rank === 'low' ? ['💡 ดาวน์น้อย ไฟแนนซ์มักดูเอกสารรายได้ละเอียดกว่า เตรียมให้ครบก่อนยื่น'] : [])].join('\n') }
}
