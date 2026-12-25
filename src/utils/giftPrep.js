// (v1.0.2970) "ต้องเตรียมของแถมอะไรบ้าง" · "ของแต่งต้องติดให้ใครบ้าง" · "อาทิตย์นี้ต้องติดฟิล์มกี่คัน"
// อ่านจากรายการของแถม/ของแต่งในใบจอง (ใบเสนอ ใบเบิกของแถม หรือใบจองกระดาษที่โยนให้ AI อ่านลงให้แล้ว) · ใช้ทั้ง LAMI และ LINE
import { dmy } from './format.js'

const THING = /ของแถม|ของแต่ง|ชุดแต่ง|อุปกรณ์(?:เสริม|ตกแต่ง)?|ฟิล์ม|พรม|กล้อง|เคลือบ|ที่ชาร์จ|เครื่องชาร์จ|wall\s?box/i
const DO = /เตรียม|ติดตั้ง|(?<!โทร)ติดให้|ต้องติด|รอติด|ยังไม่(?:ได้)?ติด|เบิก|ค้างติด|ต้องสั่ง/
const LISTS = /อะไร|ใคร|บ้าง|กี่|คันไหน|ไหม|มั้ย|รอติดตั้ง|$/
/** → { days?: 0|1|7, item? } หรือ null */
export function giftPrepAsk(q = '') {
  const s = String(q).trim().replace(/\s+/g, ' ')
  if (s.length > 60 || !THING.test(s) || !DO.test(s) || !LISTS.test(s) || /ราคา|เท่าไหร่|เท่าไร|กี่บาท|แล้ว(?!ใคร)|ค้างส่ง|หมดประกัน|ยังไง|อย่างไร/.test(s)) return null
  // "มาลีต้องเตรียมของแถมอะไร" = ถามรายคน
  if (/^(?!ของ|วันนี้|อุปกรณ์|พรุ่งนี้|อาทิตย์|สัปดาห์|ต้อง|ใคร|มี|รถ|คัน|งาน|ติด|เตรียม|ฟิล์ม|พรม|กล้อง|เคลือบ|ที่ชาร์จ|เครื่อง|ชุด|รอ|เบิก|เดือน|รายการ)[ก-๙]/.test(s.replace(/^ลูกค้า(?:ที่|คนไหน)?\s*(?=ต้อง|รอ|ยัง|ค้าง)/, ''))) return null // (v1.0.3121) "ลูกค้าที่ต้องติดฟิล์ม" = ถามรายการ ไม่ใช่ชื่อคน
  const item = s.match(/ฟิล์ม|พรม|กล้อง|เคลือบ|ชาร์จ/)?.[0] || ''
  return { ...(/วันนี้/.test(s) ? { days: 0 } : /พรุ่งนี้/.test(s) ? { days: 1 } : /อาทิตย์นี้|สัปดาห์นี้|7 วัน/.test(s) ? { days: 7 } : {}), ...(item ? { item } : {}) }
}

const GONE = ['ส่งมอบแล้ว', 'ถอนจอง', 'ยกเลิก']
const ymd = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
export function giftPrepAnswer(o = {}, bookings = [], today = '') {
  const end = o.days != null && today ? new Date(Date.parse(today) + o.days * 864e5).toISOString().slice(0, 10) : ''
  const open = (bookings || []).filter(b => b && !b.deleted && !GONE.includes(b.status))
  const rows = open.map(b => ({ b, d: ymd(b.deliveryDate), it: (b.sale?.items || []).filter(i => i && String(i.name || '').trim() && (!o.item || String(i.name).includes(o.item))).map(i => ({ name: String(i.name).trim(), sold: Number(i.salePrice) > 0 })) }))
    .filter(x => x.it.length && (!end || (x.d && x.d <= end && (o.days !== 1 || x.d === end))))
    .sort((x, y) => (x.d || '9').localeCompare(y.d || '9') || String(x.b.bookingDate || '').localeCompare(String(y.b.bookingDate || '')))
  const when = o.days === 0 ? 'ที่ส่งมอบวันนี้' : o.days === 1 ? 'ที่ส่งมอบพรุ่งนี้' : o.days === 7 ? 'ที่ส่งมอบใน 7 วัน' : 'ที่ยังไม่ส่งมอบ', what = o.item || 'ของแถม/ของแต่ง'
  const blank = end ? open.filter(b => { const d = ymd(b.deliveryDate); return d && d >= today && d <= end && (o.days !== 1 || d === end) && !(b.sale?.items || []).some(i => String(i?.name || '').trim()) }).length : 0
  if (!rows.length) return { n: 0, text: `🎁 ไม่มีใบจอง${when}ที่ใส่รายการ${what}ไว้${blank ? `\n⚠️ มีรถ${when} ${blank} คันที่ยังไม่ได้ใส่ของแถมในใบจอง` : ''}\n💡 โยนรูปใบเบิกของแถมให้ AI อ่าน หรือพิมพ์: วิภาแถมฟิล์ม กล้อง` }
  const sum = new Map()
  for (const x of rows) for (const i of x.it) sum.set(i.name, (sum.get(i.name) || 0) + 1)
  const top = [...sum.entries()].sort((a, b) => b[1] - a[1])
  return { n: rows.length, text: [
    `🎁 ${what}ที่ต้องเตรียม ${rows.length} คัน (${when})`,
    `📦 รวม: ${top.slice(0, 8).map(([k, v]) => `${k} ${v}`).join(' · ')}${top.length > 8 ? ` และอีก ${top.length - 8} อย่าง` : ''}`,
    ...rows.slice(0, 10).map(({ b, d, it }) => `• ${b.custName || b.bookingNo || 'ลูกค้า'} · ${[b.model, b.variant].filter(Boolean).join(' ')}${d ? ` · ${d < today ? '⚠️ เลยนัด' : 'ส่ง'} ${dmy(d)}` : ' · ยังไม่นัดส่ง'}\n   ${it.map(i => i.name + (i.sold ? ' (ซื้อ)' : '')).join(', ').slice(0, 160)}`),
    ...(rows.length > 10 ? [`…และอีก ${rows.length - 10} คัน`] : []),
    ...(blank ? [`⚠️ อีก ${blank} คัน${when} ยังไม่ได้ใส่ของแถมในใบจอง`] : []),
  ].join('\n') }
}
