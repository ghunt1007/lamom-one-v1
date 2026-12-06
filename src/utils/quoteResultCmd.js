// (v1.0.1895) LINE: "ใบเสนอ <ลูกค้า> ตกลง" / "ใบเสนอ <ลูกค้า> ไม่เอา [เหตุผล]" / "ใบเสนอ <ลูกค้า> ส่งแล้ว"
// ปิดวงจรใบเสนอราคาจากข้อความ 09:00 โดยไม่ต้องเปิดแอป · ฟังก์ชันล้วน (worker + แอปใช้ร่วมกัน)
import { QUOTE_LOST_REASONS } from './quoteQuestions.js'

const ACT = [
  [/^(?:ตกลง|ยอมรับ|โอเค|ok|เอา|จะจอง)$/i, 'accept'],
  [/^(?:ไม่เอา|ไม่ตกลง|ปฏิเสธ|ไม่ซื้อ|ยกเลิก)$/i, 'reject'],
  [/^(?:ส่งแล้ว|ส่งให้แล้ว)$/, 'sent'],
  [/^(?:ต่ออายุ|ขยายเวลา|ต่อเวลา)$/, 'extend'],
  // (v1.0.1924) ขอข้อความใบเสนอเดิมอีกรอบ (ส่งต่อให้ลูกค้าใหม่ ไม่เปลี่ยนสถานะ)
  [/^(?:ข้อความ|ขอข้อความ|ส่งใหม่|ส่งอีกครั้ง|ดูข้อความ)$/, 'show'],
]

export function parseQuoteResult(t = '') {
  const s = String(t).trim().replace(/\s+/g, ' ')
  const m = s.match(/^ใบ\s?เสนอ(?:ราคา)?\s+(?:คุณ\s*)?(.+?)\s+(ตกลง|ยอมรับ|โอเค|ok|เอา|จะจอง|ไม่เอา|ไม่ตกลง|ปฏิเสธ|ไม่ซื้อ|ยกเลิก|ส่งแล้ว|ส่งให้แล้ว|ต่ออายุ|ขยายเวลา|ต่อเวลา|ข้อความ|ขอข้อความ|ส่งใหม่|ส่งอีกครั้ง|ดูข้อความ)(?:\s+(.+))?$/i)
  if (!m) return null
  const q = m[1].trim()
  if (q.length < 2 || q.length > 40) return null
  const act = ACT.find(([re]) => re.test(m[2]))[1]
  const note = String(m[3] || '').trim().slice(0, 200)
  return { act, q, note, ...(act === 'reject' ? { reason: guessLostReason(note) } : {}) }
}

export function guessLostReason(note = '') {
  const s = String(note)
  if (/ราคา|แพง|งบ/.test(s)) return QUOTE_LOST_REASONS[0]
  if (/ที่อื่น|ยี่ห้อ|ร้านอื่น|คู่แข่ง|byd|mg|tesla|aion|neta|ora/i.test(s)) return QUOTE_LOST_REASONS[1]
  if (/ไฟแนนซ์|ไฟแนนท์|กู้|ผ่อนไม่ผ่าน/.test(s)) return QUOTE_LOST_REASONS[2]
  if (/ไม่พร้อม|ยังไม่|รอก่อน|ปีหน้า|เลื่อน/.test(s)) return QUOTE_LOST_REASONS[3]
  if (/ติดต่อไม่ได้|ไม่รับสาย|เงียบ/.test(s)) return QUOTE_LOST_REASONS[4]
  return QUOTE_LOST_REASONS[5]
}

// ใบที่ยังเปิดอยู่ (ร่าง/ส่งแล้ว/ตกลงแต่ยังไม่จอง) ตามชื่อหรือเบอร์ — ใบใหม่สุดก่อน
export function pickQuoteForResult(rows = [], q = '') {
  const k = x => String(x || '').replace(/\s+/g, '').toLowerCase()
  const qd = String(q).replace(/\D/g, ''), qk = k(q)
  return rows.filter(r => r && !r.deleted && ['draft', 'sent', 'accepted'].includes(r.status || 'draft') && !r.bookingId)
    .filter(r => (qd.length >= 9 && String(r.phone || '').replace(/\D/g, '').endsWith(qd.slice(-9))) || (qk.length >= 2 && k(r.customerName).includes(qk)))
    .sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))
}

export const QUOTE_RESULT_HELP = '📄 ตอบผลใบเสนอราคา:\n• ใบเสนอ <ชื่อลูกค้า> ตกลง\n• ใบเสนอ <ชื่อลูกค้า> ไม่เอา ราคาสูง\n• ใบเสนอ <ชื่อลูกค้า> ส่งแล้ว\n• ใบเสนอ <ชื่อลูกค้า> ต่ออายุ (อีก 30 วัน)\n• ใบเสนอ <ชื่อลูกค้า> ข้อความ (ขอข้อความส่งลูกค้าอีกรอบ)'
