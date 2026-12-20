// 🎁 "โปรนี้ใช่ลูกค้าคนไหน" — จับคู่แคมเปญที่ลูกค้าได้ (ส่วนลด/ดอกเบี้ย/ของแถม) กับ Lead ที่สนใจรุ่นนั้น
// ให้เซลส์มีเหตุผลโทรหาลูกค้า: โปรจะหมดใน 7 วัน หรือโปรใหม่เพิ่งเริ่ม (3 วันแรก) · ฟังก์ชันล้วน เทสได้
import { programsForCar, carSummary, CUSTOMER_TYPES, daysLeft } from './salesPrograms.js'
import { toDateStr } from './format.js'
import { classifyLostReason } from './lostReason.js'
import { greetFirst } from '../../workers/greetName.js'

export const ENDING_DAYS = 7
export const NEW_DAYS = 3
// (v1.0.2473) ลูกค้าที่เสียดีลเพราะราคา/ยังไม่พร้อม/ไฟแนนซ์ ใน 180 วัน + มีแคมเปญใหม่ที่เริ่มหลังวันเสียดีล → โอกาสกลับมา
export const LOST_REVIVE = { price: 'เคยติดเรื่องราคา', timing: 'เคยบอกขอรอก่อน', finance: 'เคยติดไฟแนนซ์' }
const LOST_MAX_DAYS = 180
const dayNum = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5
const nameOf = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || c.name || 'ลูกค้า'

// ข้อความสั้นๆ ของโปรที่ลูกค้าได้ (ใช้ทั้งในหน้าลูกค้า หน้างานวันนี้ และข้อความส่งลูกค้า)
export function promoLines(list) {
  const s = carSummary(list)
  const out = []
  if (s.customerCash) out.push(`ส่วนลดรวม ${s.customerCash.toLocaleString('en-US')} บาท`)
  if (s.bestRate) out.push(`ดอกเบี้ยพิเศษ ${s.bestRate.rate}% ดาวน์ ${s.bestRate.down}% ${s.bestRate.months} งวด${s.bestRate.financeCo ? ` (${s.bestRate.financeCo})` : ''}`)
  ;[...new Set(s.gifts)].forEach(g => out.push(`แถม ${g}`))
  return out
}

// โปรที่ลูกค้าได้วันนี้สำหรับรุ่นที่สนใจ (เฉพาะโปรฝั่งลูกค้า ไม่รวมมาร์จิ้น/ค่าบริหาร/รางวัลภายใน)
export function customerPrograms(programs, model, { brand = '', today }) {
  if (!model) return []
  return programsForCar(programs, { brand, model, date: today, isManager: false }).filter(p => CUSTOMER_TYPES.includes(p.type))
}

// customers → [{ c, name, model, list, lines, reason:'ending'|'new', left, endsOn }] เรียงด่วนสุดก่อน
export function campaignLeads(programs, customers, { today, mine = () => true, brandOf = () => '' } = {}) {
  const out = []
  const memo = new Map() // รุ่นเดียวกัน = โปรชุดเดียวกัน ไม่ต้องหาใหม่ทุกลูกค้า
  ;(customers || []).forEach(c => {
    if (!c || c.deleted || c.bookingId || !c.interestedModel) return
    let lostWhy = '', lostOn = ''
    if (c.isLost) {
      lostWhy = LOST_REVIVE[classifyLostReason(c.lostReason)] || ''
      lostOn = toDateStr(c.lostAt)
      if (!lostWhy || !/^\d{4}-\d{2}-\d{2}$/.test(lostOn) || dayNum(today) - dayNum(lostOn) > LOST_MAX_DAYS) return
    } else if (!['lead', 'pp'].includes(c.stage)) return
    if (!mine(c.assignedTo, c)) return
    if (toDateStr(c.lastContactAt) === today) return // วันนี้คุยไปแล้ว ไม่ต้องขึ้นซ้ำ
    const key = String(c.interestedModel)
    if (!memo.has(key)) memo.set(key, customerPrograms(programs, c.interestedModel, { brand: brandOf(c.interestedModel), today }))
    const list = memo.get(key)
    if (!list.length) return
    if (c.isLost) {
      const newer = list.filter(p => p.dateFrom && p.dateFrom > lostOn).map(p => p.dateFrom).sort()
      if (!newer.length || (toDateStr(c.lastContactAt) || '') >= newer[0]) return // ยังไม่มีโปรใหม่หลังเสียดีล หรือทักไปแล้ว
      const lines = promoLines(list)
      if (!lines.length) return
      const lf = list.map(p => daysLeft(p, today)).filter(n => n !== null && n >= 0)
      out.push({ c, name: nameOf(c), model: c.interestedModel, list, lines, reason: 'lost', lostWhy, left: lf.length ? Math.min(...lf) : null })
      return
    }
    const lefts = list.map(p => daysLeft(p, today)).filter(n => n !== null && n >= 0)
    const left = lefts.length ? Math.min(...lefts) : null
    const fresh = list.some(p => p.dateFrom && dayNum(today) - dayNum(p.dateFrom) < NEW_DAYS)
    const reason = left !== null && left <= ENDING_DAYS ? 'ending' : fresh ? 'new' : ''
    if (!reason) return
    const lines = promoLines(list)
    if (!lines.length) return
    out.push({ c, name: nameOf(c), model: c.interestedModel, list, lines, reason, left })
  })
  return out.sort((a, b) => (a.reason === 'ending' ? a.left : a.reason === 'lost' ? 50 : 99) - (b.reason === 'ending' ? b.left : b.reason === 'lost' ? 50 : 99) || a.name.localeCompare(b.name, 'th'))
}

// ข้อความทักลูกค้า (แก้ได้ก่อนส่ง) — ไม่มีข้อมูลภายใน
export function campaignMessage(row) {
  const first = greetFirst(row.c.firstName)
  const hi = first ? `สวัสดีครับคุณ${first}` : 'สวัสดีครับ'
  const when = row.reason === 'ending' ? (row.left === 0 ? 'ถึงวันนี้วันสุดท้าย' : `ถึงอีก ${row.left} วันเท่านั้น`) : 'เพิ่งเริ่มเดือนนี้'
  // (v1.0.2473) ลูกค้าที่เคยติดเรื่องราคา/ขอรอก่อน — เปิดด้วยการทักถามข่าวและบอกว่ามีข้อเสนอใหม่
  if (row.reason === 'lost') return [`${hi} ครั้งก่อนที่คุยเรื่อง ${row.model} ไว้ ตอนนี้มีโปรใหม่ที่อาจคุ้มขึ้นครับ`, ...row.lines.map(x => '• ' + x), ...(row.left != null ? [`(ถึงอีก ${row.left} วัน)`] : []), 'ถ้ายังสนใจอยู่ ให้คำนวณค่างวดใหม่ให้ดูได้เลยครับ 🙏'].join('\n')
  return [`${hi} ${row.model} ตอนนี้มีโปรพิเศษ${when}ครับ`, ...row.lines.map(x => '• ' + x), 'สนใจนัดดูรถหรือให้คำนวณค่างวดให้ ทักกลับได้เลยครับ 🙏'].join('\n')
}
