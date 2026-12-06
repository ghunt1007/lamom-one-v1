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
  // (v1.0.1948) ลูกค้ายังไม่ตัดสินใจ → เลื่อนนัดโทรถามผลไป N วัน (ค่าเริ่ม 3) ไม่เปลี่ยนสถานะใบ
  [/^(?:ยังคิดอยู่|ขอคิดก่อน|ขอคิดดู|ยังไม่ตัดสินใจ|รอตัดสินใจ|ขอเวลาคิด)$/, 'think'],
]

export function parseQuoteResult(t = '') {
  // (v1.0.1962) พิมพ์แบบพูด: "...ตกลงแล้ว" / "...ลูกค้าไม่เอา" / "...ส่งแล้วครับ" / "ส่งใบเสนอ วิภา แล้ว"
  const s = String(t).trim().replace(/\s+/g, ' ').replace(/(?:\s*(?:ครับ|คับ|ค่ะ|คะ|จ้า|จ้ะ|นะ|น้า))+$/, '')
  const sm = s.match(/^ส่งใบ\s?เสนอ(?:ราคา)?\s*(?:ให้)?\s*(?:คุณ\s*)?(.+?)\s*(?:แล้ว|เรียบร้อย(?:แล้ว)?)$/)
  if (sm && sm[1].trim().length >= 2 && sm[1].trim().length <= 40 && !/^(?:ราคา|ทั้งหมด|ครบ|หมด|ไป|ให้|ลูกค้า)/.test(sm[1].trim())) return { act: 'sent', q: sm[1].trim(), note: '' }
  // (v1.0.1977) ชื่อขึ้นก่อน ไม่มีคำว่าใบเสนอ: "วิภาไม่เอาแล้ว ราคาแพง" / "คุณสมชายตกลงแล้ว" / "วิภายังคิดอยู่ 7วัน"
  // (v1.0.2020) "วิภาไม่สนใจแล้ว" = ไม่เอาแล้ว
  const nf = s.replace(/ไม่สนใจ(?:แล้ว)?(?=\s|$)/, 'ไม่เอาแล้ว').match(/^(?:ลูกค้า\s*)?(?:คุณ\s*)?([^\s\d]{2,20}?)\s*(?:(ตกลง|ไม่เอา|ไม่ซื้อ|จอง|โอน(?:เงิน)?(?:จอง|มัดจำ)|วาง(?:เงิน)?(?:จอง|มัดจำ))(?:ซื้อ)?(?:รถ)?แล้ว|(ยังคิดอยู่|ขอคิดก่อน|ขอคิดดู(?:ก่อน)?))(?:\s+(.+))?$/)
  if (nf && !/^(?:ใคร|ลูกค้า|คนไหน|ไหน|ที่|ใบ|ทุก|มี|ยัง|เขา|เค้า|ผม|ฉัน|หนู|เรา|พี่|น้อง|แฟน|คน|ทีม|เซลส์|ส่วนใหญ่|หลาย)/.test(nf[1]) && !/ใบ\s?เสนอ|ทดลองขับ|จอง|นัด|ลีด|ส่วนลด|ราคา|รุ่น|รถ/.test(nf[1])) {
    // (v1.0.1998) "วิภาจองแล้ว" / "วิภาโอนเงินจองแล้ว" = ตกลง (ใบจองยังคีย์ใน Sheet ตามปกติ)
    const booked = !!nf[2] && /จอง|มัดจำ/.test(nf[2])
    const a = nf[2] ? (nf[2] === 'ตกลง' || booked ? 'accept' : 'reject') : 'think'
    const n = String(nf[4] || '').trim().slice(0, 200)
    return { act: a, q: nf[1], note: n, nameFirst: true, ...(booked ? { booked: true } : {}), ...(a === 'reject' ? { reason: guessLostReason(n) } : {}), ...(a === 'think' ? { days: thinkDays(n) } : {}) }
  }
  const m = s.match(/^ใบ\s?เสนอ(?:ราคา)?\s+(?:คุณ\s*)?(.+?)\s+(?:ลูกค้า\s*)?(ตกลง|ยอมรับ|โอเค|ok|เอา|จะจอง|ไม่เอา|ไม่ตกลง|ปฏิเสธ|ไม่ซื้อ|ยกเลิก|ส่งแล้ว|ส่งให้แล้ว|ต่ออายุ|ขยายเวลา|ต่อเวลา|ข้อความ|ขอข้อความ|ส่งใหม่|ส่งอีกครั้ง|ดูข้อความ|ยังคิดอยู่|ขอคิดก่อน|ขอคิดดู|ยังไม่ตัดสินใจ|รอตัดสินใจ|ขอเวลาคิด)(?:แล้ว)?(?:\s+(.+))?$/i)
  if (!m) return null
  const q = m[1].trim()
  if (q.length < 2 || q.length > 40) return null
  const act = ACT.find(([re]) => re.test(m[2]))[1]
  const note = String(m[3] || '').trim().slice(0, 200)
  return { act, q, note, ...(act === 'reject' ? { reason: guessLostReason(note) } : {}), ...(act === 'think' ? { days: thinkDays(note) } : {}) }
}

// "ยังคิดอยู่ 7วัน" / "อีก 1 สัปดาห์" / "พรุ่งนี้" → จำนวนวันที่จะโทรอีกครั้ง (1–30, ค่าเริ่ม 3)
export function thinkDays(note = '') {
  const s = String(note)
  if (/พรุ่งนี้/.test(s)) return 1
  const w = s.match(/(\d+)\s*(?:สัปดาห์|อาทิตย์|wk)/); if (w) return Math.min(30, Math.max(1, +w[1] * 7))
  if (/(?:สัปดาห์|อาทิตย์)หน้า/.test(s)) return 7
  const d = s.match(/(\d+)\s*วัน/); if (d) return Math.min(30, Math.max(1, +d[1]))
  return 3
}

// (v1.0.1953) "ใบเสนอ วิภา" (มีแค่ชื่อลูกค้า) → { act: 'show', q } · คำทั่วไป (ค้าง/เดือนนี้/ของฉัน…) ไม่ใช่ชื่อ
export function parseQuoteNameOnly(t = '') {
  // (v1.0.2008) "ส่งใบเสนอ วิภา" / "ขอใบเสนอวิภา" (ไม่มี "แล้ว") = ขอข้อความใบเสนอไปส่ง
  const nm = String(t).trim().replace(/\s+/g, ' ').replace(/^(?:ส่ง|ขอ|ดู|เปิด)(?=ใบ\s?เสนอ)/, '').replace(/^(ใบ\s?เสนอ(?:ราคา)?)(?:ให้)(?=\s*\S)/, '$1 ').match(/^ใบ\s?เสนอ(?:ราคา)?(?:\s+|\s*(?=ของ|คุณ))(?:ของ\s*)?(?:คุณ\s*)?([^\s\d]{2,20}(?:\s+[^\s\d]{2,20})?)$/)
  if (!nm || /ค้าง|ทั้งหมด|เดือน|วันนี้|สัปดาห์|อาทิตย์|ฉัน|ผม|หนู|เรา|ทีม|กี่|ไหน|อะไร|ยัง|มี|ที่|เท่า|ล่าสุด|หมด|ใกล้|ส่ง|ร่าง|ตกลง|ไม่|บ้าง|ปี|ใคร|รวม|สรุป|ยอด|ราคา|รุ่น|รถ|ลูกค้า|เซลส์/.test(nm[1])) return null
  return { act: 'show', q: nm[1].trim(), note: '' }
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

// (v1.0.1934) ลูกค้าไม่เอา → ขั้นต่อไปตามเหตุผล (คำสั่ง LINE ที่พิมพ์ต่อได้ทันที)
export function rejectNextStep(reason = '', first = '', model = '') {
  const n = String(first || '').trim() || '<ชื่อ>'
  const m = String(model || '').replace(/\s*\(\d{4}\)\s*/g, ' ').trim()
  if (reason === QUOTE_LOST_REASONS[0]) return `💡 ยังพอช่วยได้ — ขอส่วนลดเพิ่ม พิมพ์: ขอส่วนลด ${n} ${m || '<รุ่น>'} <ยอด>`
  if (reason === QUOTE_LOST_REASONS[1]) return `💡 ลูกค้าซื้อที่อื่นแล้ว ปิดลูกค้า พิมพ์: เสียดีล ${n} ซื้อที่อื่น`
  if (reason === QUOTE_LOST_REASONS[2]) return `💡 ลองไฟแนนซ์อื่น/เพิ่มดาวน์ — หรือปิดลูกค้า พิมพ์: เสียดีล ${n} ไฟแนนซ์ไม่ผ่าน`
  if (reason === QUOTE_LOST_REASONS[3]) return `💡 นัดถามใหม่อีกเดือน พิมพ์: นัด ${n} 30วัน`
  if (reason === QUOTE_LOST_REASONS[4]) return `💡 นัดโทรอีกครั้ง พิมพ์: นัด ${n} 3วัน`
  return ''
}

export const QUOTE_RESULT_HELP = '📄 ตอบผลใบเสนอราคา:\n• ใบเสนอ <ชื่อลูกค้า> ตกลง\n• ใบเสนอ <ชื่อลูกค้า> ไม่เอา ราคาสูง\n• ใบเสนอ <ชื่อลูกค้า> ส่งแล้ว\n• ใบเสนอ <ชื่อลูกค้า> ต่ออายุ (อีก 30 วัน)\n• ใบเสนอ <ชื่อลูกค้า> ข้อความ (ขอข้อความส่งลูกค้าอีกรอบ)\n• ใบเสนอ <ชื่อลูกค้า> ยังคิดอยู่ [7วัน] (เลื่อนนัดโทรถามผล)'
