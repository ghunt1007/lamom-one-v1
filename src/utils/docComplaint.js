// (v1.0.2874) 📢 แชต/หนังสือที่ลูกค้าร้องเรียน → ลงหน้าเรื่องร้องเรียน + นัดโทรแก้ไขวันนี้ + แจ้งผู้จัดการ
// ฟังก์ชันล้วน ใช้ทั้งเว็บ (DocReader.js) และ LINE (workers/lineDoc.js)
import { looseText, looseYes } from './looseRead.js'

const CATS = { product: 'ปัญหารถ', service: 'บริการซ่อม', sales: 'ทีมขาย', delivery: 'การส่งมอบรถ', billing: 'การเงิน', staff: 'พนักงาน', other: 'อื่นๆ' }
export const COMPLAINT_PURPOSE = 'ลูกค้าร้องเรียน'
export const COMPLAINT_PROMPT = `12.1) ถ้าลูกค้า "ร้องเรียน/ไม่พอใจเรื่องที่เกิดขึ้นแล้ว" (รถมีตำหนิ ส่งมอบช้ากว่านัด ของแถมไม่ครบ พนักงานไม่ดี ขอเงินคืนเพราะไม่พอใจ ขู่โพสต์/ฟ้อง) ให้เพิ่ม "complaint" ใน chat:
{"subject":"เรื่องที่ร้องเรียน สั้นๆ","detail":"เกิดอะไรขึ้น ลูกค้าต้องการให้ทำอะไร","category":"product (ตัวรถ) | service (ศูนย์ซ่อม) | sales (ทีมขาย) | delivery (ส่งมอบ) | billing (เงิน) | staff (พนักงาน) | other","urgent":true ถ้าลูกค้าโกรธมาก ขู่โพสต์/ฟ้อง/สคบ. หรือเรื่องความปลอดภัย}
แค่ต่อราคา บ่นว่าแพง หรือถามคำถาม ไม่ใช่การร้องเรียน (ไม่ต้องใส่ complaint) · ร่าง reply ให้ขอโทษและบอกว่าจะตรวจสอบ ห้ามรับปากชดเชย`

/** คำตอบ AI → { subject, detail, category, urgent } · ไม่มีเรื่องร้องเรียน = null */
export function cleanComplaint(v) {
  if (typeof v === 'string') v = { subject: v }
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const t = (x, n) => looseText(x).replace(/\s+/g, ' ').trim().slice(0, n)
  const subject = t(v.subject, 120) || t(v.detail, 120)
  if (subject.length < 3 || /^(?:ไม่มี|ไม่ได้ร้องเรียน|none|null|no|false|n\/a|-+)$/i.test(subject)) return null
  const c = t(v.category, 40).toLowerCase(), category = Object.keys(CATS).find(k => c.startsWith(k)) || Object.keys(CATS).find(k => CATS[k] === c) || 'other'
  return { subject, detail: t(v.detail, 600), category, urgent: looseYes(v.urgent) }
}

export const complaintLine = v => v ? `📢 ร้องเรียน${v.urgent ? ' (ด่วน)' : ''}: ${v.subject} · ${CATS[v.category] || CATS.other}` : ''

const p9 = v => String(v || '').replace(/\D/g, '').slice(-9)
const fullName = c => [c.firstName, c.lastName].filter(Boolean).join(' ').trim() || 'ลูกค้า'
const CLOSED = ['resolved', 'closed']

/** แถวในหน้าเรื่องร้องเรียน · ลูกค้าคนนี้มีเรื่องหมวดเดียวกันค้างอยู่แล้ว = { dup, id } (ไม่เปิดซ้ำ) */
export function complaintRecord(v, c = {}, { today = '', rows = [], booking = null } = {}) {
  if (!v?.subject || !c?.id) return null
  const same = (rows || []).find(x => x && !x.deleted && !CLOSED.includes(x.status) && (x.category || 'other') === v.category && (x.customerId === c.id || (p9(c.phone).length === 9 && p9(x.phone) === p9(c.phone))))
  if (same) return { dup: true, id: same.id }
  const car = booking ? [booking.model, booking.whitePlate || booking.redPlate].filter(x => String(x || '').trim().length > 1).join(' ') : ''
  return { custName: fullName(c), customerId: c.id, phone: c.phone || '', vehicle: car || c.interestedModel || '', category: v.category, priority: v.urgent ? 'critical' : 'high',
    subject: v.subject, detail: v.detail || '', assignedTo: c.assignedTo || '', status: 'open', openDate: today, closedDate: null, response: '', via: 'ai-doc' }
}

/** นัดโทรแก้ไขวันนี้ให้ผู้ดูแล (มีนัดร้องเรียนค้างอยู่แล้ว = ไม่ซ้ำ) */
export function complaintFollowup(v, c = {}, { today = '', followups = [], reply = '' } = {}) {
  if (!v?.subject || !c?.id || !today) return null
  if ((followups || []).some(f => f && !f.deleted && f.customerId === c.id && f.status !== 'done' && f.purpose === COMPLAINT_PURPOSE)) return null
  return { customerId: c.id, customerName: fullName(c), phone: c.phone || '', vehicleModel: c.interestedModel || '', salesperson: c.assignedTo || '', type: 'call', purpose: COMPLAINT_PURPOSE,
    note: `📢 โทรขอโทษ/ตามเรื่อง: ${v.subject}${v.detail ? ` · ${v.detail}` : ''}`.slice(0, 300), dueDate: today, status: 'pending', result: '', via: 'ai-doc', ...(reply ? { draft: String(reply).slice(0, 1000) } : {}) }
}

/** พิมพ์เล่าใน LINE/LAMI "วิภาร้องเรียนเรื่องรถมีรอย" → เรื่องร้องเรียน · บ่นลอยๆ ไม่บอกเรื่อง = null (จดโน้ตอย่างเดียว) */
export function complaintFromStory(text = '') {
  const s = String(text).replace(/\s+/g, ' ').trim()
  if (/ไม่ได้ร้องเรียน|หายโกรธ|เคลียร์แล้ว|จบแล้ว|แก้(?:ไข)?ให้แล้ว/.test(s)) return null
  const m = s.match(/(?:ขอ)?(?:ร้องเรียน|(?:จะ|ขู่)ฟ้อง|ขู่(?:จะ)?โพสต์|แจ้ง\s*สคบ\.?)(.*)$/) || s.match(/(?:ไม่(?:ค่อย)?พอใจ|โกรธ|โวย|ตำหนิ)\S{0,6}?\s*(?:เรื่อง|ที่|เพราะ)(.*)$/)
  if (!m) return null
  const about = m[1].replace(/^\s*(?:มา|ว่า|เรื่อง|ที่|เพราะ|:)+\s*/, '').trim()
  if (about.length < 3) return null
  const category = /พนักงาน|เซลส์|พูดจา|มารยาท|บริการแย่/.test(about) ? 'staff' : /ซ่อม|ศูนย์|เช็คระยะ/.test(about) ? 'service' : /ส่งมอบ|ช้า|รอนาน|เลื่อน/.test(about) ? 'delivery' : /เงิน|บิล|ค่า|ส่วนลด|ของแถม/.test(about) ? 'billing' : /รถ|รอย|เสียง|แบต|จอ|แอร์|สี|ชาร์จ/.test(about) ? 'product' : 'other'
  return { subject: about.slice(0, 120), detail: s.slice(0, 600), category, urgent: /ฟ้อง|โพสต์|สคบ|โกรธมาก|อันตราย|เบรก/.test(s) }
}

/** บรรทัดเตือนในสรุปลูกค้า: มีเรื่องร้องเรียนที่ยังไม่ปิด ('' = ไม่มี) */
export function openComplaintLine(rows = [], c = {}) {
  const mine = (rows || []).filter(x => x && !x.deleted && !CLOSED.includes(x.status) && ((x.customerId && x.customerId === c.id) || (p9(c.phone).length === 9 && p9(x.phone) === p9(c.phone))))
  return mine.length ? `🚨 มีเรื่องร้องเรียนค้าง${mine.length > 1 ? ` ${mine.length} เรื่อง` : ''}: ${String(mine[0].subject || '-').slice(0, 80)} — คุยเรื่องนี้ก่อนเสนอขาย` : ''
}
