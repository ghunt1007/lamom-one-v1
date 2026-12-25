// (v1.0.2942) "ใครต้องเซ็นสัญญาวันนี้" / "สัปดาห์นี้นัดเซ็นใครบ้าง" → ใบจองที่นัดเซ็นวันนั้น + ที่ไฟแนนซ์ผ่านแล้วแต่ยังไม่มีวันเซ็น · ฟังก์ชันล้วน
import { dmy } from './format.js'
import { isCashBooking } from './finance.js'

export function signDayAsk(q = '') {
  const s = String(q).replace(/\s+/g, '').replace(/(สัญญา)+/g, 'สัญญา') // (v1.0.3139) คำซ้ำจากตัวแปลงคำ
  if (s.length > 45 || !/เซ็น/.test(s) || !/วันนี้|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้/.test(s) || !/ใคร|บ้าง|กี่คน|กี่ราย|คนไหน|ไหม|^(?:วันนี้|พรุ่งนี้)?นัดเซ็น(?:สัญญา)?(?:วันนี้|พรุ่งนี้|สัปดาห์นี้|อาทิตย์นี้)?$/.test(s) || /ใบเสนอ|เอกสาร|ใบลา/.test(s)) return null
  return { day: /พรุ่งนี้/.test(s) ? 'tomorrow' : /สัปดาห์|อาทิตย์/.test(s) ? 'week' : 'today' }
}
const ymd = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
const shift = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10)
/** bookings กรองสิทธิ์มาแล้ว */
export function signDayAnswer({ day = 'today' } = {}, bookings = [], today = '') {
  const from = day === 'tomorrow' ? shift(today, 1) : today, to = day === 'week' ? shift(today, 6) : from
  const open = (bookings || []).filter(b => b && !b.deleted && !b.rightsOnly && !['ถอนจอง', 'ยกเลิก', 'ส่งมอบแล้ว'].includes(b.status) && !isCashBooking(b))
  const list = open.filter(b => { const d = ymd(b.signDate); return d && d >= from && d <= to }).sort((a, b) => ymd(a.signDate).localeCompare(ymd(b.signDate)))
  const wait = open.filter(b => !ymd(b.signDate) && ['ผ่าน', 'รอเซ็นสัญญา', 'รอเซ็นต์'].includes(b.finStatus))
  const line = b => `• ${String(b.custName || 'ลูกค้า').trim()}${b.model ? ` · ${b.model}` : ''}${b.financeCo ? ` · ${b.financeCo}` : ''}`
  const label = day === 'week' ? `7 วันนี้ (${dmy(from)}–${dmy(to)})` : `${day === 'tomorrow' ? 'พรุ่งนี้' : 'วันนี้'} (${dmy(from)})`
  return { n: list.length + wait.length, text: [
    list.length ? `✍️ เซ็นสัญญา${label} ${list.length} ราย` : `✍️ ${label} ยังไม่มีนัดเซ็นสัญญา`,
    ...list.slice(0, 10).map(b => line(b) + (day === 'week' ? ` · ${dmy(ymd(b.signDate))}` : '')),
    ...(wait.length ? ['', `📞 ไฟแนนซ์ผ่านแล้ว แต่ยังไม่ลงวันเซ็น ${wait.length} ราย — โทรนัดเลย`, ...wait.slice(0, 8).map(line), ...(wait.length > 8 ? [`… อีก ${wait.length - 8} ราย`] : [])] : [])].join('\n') }
}
