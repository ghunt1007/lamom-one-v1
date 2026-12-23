// (v1.0.1724) ✋ รับเรื่องจาก LINE — คนในฝ่ายที่ได้ LINE "งานถึงฝ่าย…" พิมพ์ "รับ BK1000" ได้เลย ไม่ต้องเปิดแอป
// ผลเหมือนกด ✋ รับเรื่องแล้ว ในแอป: lastHandoff.ackAt/ackBy + ต่อท้าย handoffLog (ดู src/utils/handoffModal.js)
// ไฟล์นี้เป็นฟังก์ชันล้วน (แยก/ทดสอบได้) — ตัวเขียน Firestore อยู่ใน daily-report.js

// "รับ BK1000" · "รับเรื่อง BK-1000" · "✋ รับแล้ว SKA0000002" → { bookingNo }
// (v1.0.1734) ข้อความต่อท้าย = ตอบกลับคนที่แจ้ง: "รับ BK1000 ขอสลิปเงินเดือนเพิ่ม" → { bookingNo, note }
export function parseAckCommand(text) {
  const t = String(text || '').trim().replace(/^✋\s*/, '')
  const m = t.match(/^รับ(?:เรื่อง)?(?:แล้ว)?\s*(?:ใบจอง\s*)?([A-Za-z]{1,5}[-\s]?\d{3,})(?:\s*(?:แล้ว|ครับ|ค่ะ|คะ|นะ)(?=[\s:：\-–—]|$))*(?:[\s:：\-–—]+([\s\S]+))?$/)
  if (!m) return null
  const note = String(m[2] || '').trim().replace(/^[:：\-–—]\s*/, '').slice(0, 300)
  return note && !/^(?:แล้ว|ครับ|ค่ะ|คะ|นะ|\s)+$/.test(note) ? { bookingNo: m[1], note } : { bookingNo: m[1] }
}
const normNo = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '')
export const sameBookingNo = (a, b) => !!normNo(a) && normNo(a) === normNo(b)

// JS → Firestore REST value (รองรับ map/array/string/number/boolean/null)
export function toFsValue(v) {
  if (v === null || v === undefined) return { nullValue: null }
  if (typeof v === 'boolean') return { booleanValue: v }
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v }
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFsValue) } }
  if (typeof v === 'object') return { mapValue: { fields: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, toFsValue(x)])) } }
  return { stringValue: String(v) }
}

const DEPT_LABEL = { sales: 'ขาย', admin: 'ธุรการ/คีย์ระบบ', finance: 'การเงิน/ไฟแนนซ์', stock: 'สต็อกรถ', prep: 'เตรียมส่งมอบ', registration: 'ทะเบียน' }

// ใบจอง + ชื่อผู้รับ → { lastHandoff, handoffLog, reply } หรือ { reply } อย่างเดียวถ้ารับไม่ได้
export function ackPlan(b, byName, nowIso, note = '') {
  const h = b?.lastHandoff
  const no = b?.bookingNo || ''
  if (!h || !h.at) return { reply: `ℹ️ ${no} ยังไม่มีใครแจ้งฝ่าย — ไม่มีเรื่องให้รับ` }
  const label = DEPT_LABEL[h.dept] || h.dept || ''
  if (h.ackAt) return { reply: `✋ ${no} ฝ่าย${label}รับเรื่องไปแล้ว${h.ackBy ? ' โดย ' + h.ackBy : ''}` }
  const lastHandoff = { ...h, ackAt: nowIso, ackBy: byName || '', ...(note ? { ackNote: note } : {}) }
  const log = Array.isArray(b.handoffLog) ? b.handoffLog.filter(x => x && x.at) : []
  const handoffLog = [...log, { t: 'ack', dept: h.dept, at: nowIso, by: byName || '', via: 'line', ...(note ? { note } : {}) }].slice(-20)
  const first = String(b.custName || 'ลูกค้า').trim().split(/\s+/)[0]
  return {
    lastHandoff, handoffLog,
    reply: `✋ บันทึกแล้ว: ฝ่าย${label}รับเรื่อง ${no} ${first}${note ? `\n💬 ${note}` : ''}${h.by ? `\nแจ้งกลับ ${h.by} แล้ว` : ''}`,
    notice: { title: `✋ ฝ่าย${label}รับเรื่องแล้ว: ${no} ${first}`.trim(), body: (byName ? `โดย ${byName} (ทาง LINE)` : 'ทาง LINE') + (note ? `\n💬 ${note}` : ''), link: '/crm/bookings?id=' + encodeURIComponent(b.id || '') },
  }
}

// บรรทัดท้ายข้อความ LINE "งานถึงฝ่าย…" — บอกวิธีรับเรื่องใน LINE (ดึงเลขใบจองจากหัวข้อ)
export function ackHintLine(title) {
  const c = String(title || '').match(/^💬\s*([A-Za-z]{1,5}[-]?\d{3,})\s/)
  if (c) return `💬 ตอบกลับ: พิมพ์ "ตอบ ${c[1]} ข้อความ"`
  const m = String(title || '').match(/งานถึงฝ่าย[^:]*:\s*([A-Za-z]{1,5}[-]?\d{3,})/)
  return m ? `✋ รับเรื่อง: พิมพ์ "รับ ${m[1]}" (ต่อท้ายข้อความเพื่อตอบกลับได้)` : ''
}

// (v1.0.1740) 🔥 งานด่วนจาก LINE: "ด่วน BK1000 ลูกค้าขอรับรถวันศุกร์" · "🔥 BK1000" · "ยกเลิกด่วน BK1000"
export function parseUrgentCommand(text) {
  const t = String(text || '').trim()
  const off = t.match(/^(?:ยกเลิก|เลิก|ไม่)\s*(?:🔥\s*)?ด่วน\s*(?:ใบจอง\s*)?([A-Za-z]{1,5}[-\s]?\d{3,})\s*$/)
  if (off) return { bookingNo: off[1], on: false }
  const m = t.match(/^(?:(?:🔥\s*)?(?:งาน)?ด่วน|🔥)\s*(?:ใบจอง\s*)?([A-Za-z]{1,5}[-\s]?\d{3,})(?:[\s:：\-–—]+([\s\S]+))?$/)
  if (!m) return null
  const note = String(m[2] || '').trim().slice(0, 300)
  return note ? { bookingNo: m[1], on: true, note } : { bookingNo: m[1], on: true }
}

// (v1.0.1766) 📣 แจ้งฝ่ายจาก LINE (ไม่ใช่งานด่วน): "แจ้งฝ่าย BK1000 เอกสารครบแล้ว" → แจ้งฝ่ายที่งานค้างอยู่ตอนนี้
export function parsePlainHandoffCommand(text) {
  const t = String(text || '').trim()
  const m = t.match(/^(?:📣\s*)?แจ้ง(?:ฝ่าย|งาน)?\s*(?:ใบจอง\s*)?([A-Za-z]{1,5}[-\s]?\d{3,})(?:[\s:：\-–—]+([\s\S]+))?$/)
  if (!m) return null
  const note = String(m[2] || '').trim().slice(0, 300)
  return note ? { bookingNo: m[1], on: true, plain: true, note } : { bookingNo: m[1], on: true, plain: true }
}

// (v1.0.2938) แจ้งด้วยชื่อลูกค้า ไม่ต้องจำเลขใบจอง + ระบุฝ่ายเอง:
// "แจ้งการเงิน มานะ โอนแล้ว" · "แจ้งฝ่าย มานะ เอกสารครบ" · "ด่วน มานะ ขอรับรถศุกร์" · "แจ้งผู้จัดการ มานะขอคุยด้วย"
const DEPT_WORDS = [['finance', '(?:ฝ่าย)?(?:การเงิน|บัญชี|ไฟแนนซ์)'], ['stock', '(?:ฝ่าย)?(?:สต็อก|สต๊อก|คลังรถ)'], ['admin', '(?:ฝ่าย)?(?:ธุรการ|แอดมิน)'], ['prep', '(?:ฝ่าย)?(?:เตรียมส่งมอบ|ส่งมอบ|เตรียมรถ|ช่าง)'], ['registration', '(?:ฝ่าย)?ทะเบียน'], ['', 'ฝ่าย']]
const NAME = '(?:ของ\\s*)?(?:คุณ|ลูกค้า)?\\s*([ก-๙]{2,20})'
const NOT_WHO = /^(?:ว่า|รถ|ลูกค้า|ทุก|ทั้ง|เรื่อง|ให้|งาน|ป้าย|ประกัน|ใคร|แล้ว|ยัง|อะไร|ที่|ค้าง|ทีม|ร้าน|เล่ม|มี|ไหม|กี่|ขอ|ช่วย)/
export function parseNameHandoff(text) {
  const t = String(text || '').trim().replace(/[ \t]+/g, ' ')
  if (/[?？]$|(?:ไหม|หรือยัง|รึยัง|กี่\S*)$/.test(t)) return null
  let m = t.match(/^แจ้ง\s*(?:ผู้จัดการ|ผจก\.?|หัวหน้า|เจ้าของ(?:ร้าน)?|บอส)\s*(?:ว่า)?\s*[:：]?\s*([\s\S]{3,300})$/)
  if (m) return { boss: true, note: m[1].trim() }
  for (const [dept, w] of DEPT_WORDS) {
    m = t.match(new RegExp(`^แจ้ง\\s*${w}\\s+${NAME}\\s+([\\s\\S]{2,300})$`))
    const no = dept && t.match(new RegExp(`^แจ้ง\\s*${w}\\s*([A-Za-z]{1,5}[-\\s]?\\d{3,})[\\s:：-]+([\\s\\S]{2,300})$`))
    if (no) return { bookingNo: no[1], dept, on: true, plain: true, note: no[2].trim() }
    if (m && !NOT_WHO.test(m[1])) return { who: m[1], ...(dept ? { dept } : {}), on: true, plain: true, note: m[2].trim() }
  }
  m = t.match(new RegExp(`^(?:🔥\\s*)?(?:งาน)?ด่วน\\s*[:：]?\\s*${NAME}\\s+([\\s\\S]{2,300})$`))
  return m && !NOT_WHO.test(m[1]) ? { who: m[1], on: true, note: m[2].trim() } : null
}
/** ใบจองที่ยังเปิดอยู่ของชื่อนี้ (ชื่อตรงก่อน แล้วค่อยขึ้นต้นด้วย) */
export function bookingsByName(list = [], who = '', isOpen = () => true) {
  const k = v => String(v || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').replace(/\s+/g, ' ').trim()
  const w = k(who), live = list.filter(b => b && !b.deleted && b.bookingNo && isOpen(b) && k(b.custName).startsWith(w))
  const exact = live.filter(b => k(b.custName).split(' ')[0] === w)
  return exact.length ? exact : live
}

// (v1.0.1752) 💬 คุยงานในใบจองจาก LINE: "ตอบ BK1000 เอกสารครบแล้ว" · "💬 BK1000 ลูกค้าขอเลื่อนเป็นเสาร์"
export function parseBookingMsgCommand(text) {
  const t = String(text || '').trim()
  const m = t.match(/^(?:💬\s*|ตอบ\s*|ข้อความ(?:ถึง)?\s*)(?:ใบจอง\s*)?([A-Za-z]{1,5}[-]?\d{3,})[\s:：\-–—]+([\s\S]{2,})$/)
  return m ? { bookingNo: m[1], note: m[2].trim().slice(0, 300) } : null
}
