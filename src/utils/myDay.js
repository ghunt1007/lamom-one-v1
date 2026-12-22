import { carOf } from './carLabel.js'
// "งานของฉันวันนี้" — รวมงานที่เซลส์ต้องทำวันนี้ไว้หน้าเดียว (เกณฑ์เดียวกับข้อความเตือน 9 โมงเช้าใน
// workers/daily-report.js: Lead ไม่ได้ติดตามเกิน 3 วัน, Follow-up ถึงกำหนด/เลยกำหนด, ส่งมอบแล้วยังไม่กรอกรายได้,
// ใบจองค้างเกิน 14 วัน) + นัดส่งมอบ 7 วันข้างหน้า และ Lead ใหม่วันนี้ — ฟังก์ชันล้วน ไม่แตะฐานข้อมูล เทสได้
import { toDate } from './format.js'
import { DELIVERED_STATUSES } from './bookingStatus.js'
import { needsIncome } from './salesIncome.js'
import { usedSteps, stepStatus, lateSteps, PREP_STEPS, afterDeliveryRows } from './deliveryPrep.js'
import { classifyLostReason } from './lostReason.js'
import { isFinancePassed } from './finance.js'
import { finApproveDays, finSlowNote } from './finSpeed.js'

export const STALE_LEAD_DAYS = 3
export const RETURNING_DAYS = 3 // ลูกค้าเดิมทักกลับมา: แสดงในหน้างานวันนี้กี่วัน
export const STUCK_BOOKING_DAYS = 14
export const UPCOMING_DELIVERY_DAYS = 7
export const FINANCE_WAIT_DAYS = 3
// ลูกค้าที่เสียดีลเพราะเหตุผลที่ "เปลี่ยนได้ตามเวลา" (ยังไม่พร้อม/ไฟแนนซ์/ราคา/ติดต่อไม่ได้) ครบ 30 วัน → ลองติดต่อใหม่
// ไม่รวมคนที่ซื้อคู่แข่งไปแล้ว ดูแค่ช่วง 30–120 วัน (เก่ากว่านั้นถือว่าหมดโอกาส) และยังไม่ได้ติดต่อหลังเสียดีล
export const REVISIT_MIN_DAYS = 30
export const REVISIT_MAX_DAYS = 120
const REVISIT_REASONS = ['timing', 'finance', 'price', 'no_contact']
import { CANCELLED_STATUSES as CANCELLED } from './bookingStatus.js'
const UNSCHEDULED_STATUSES = ['รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ']

// วันที่ตามเวลาไทย 'YYYY-MM-DD' ของค่าวันที่ทุกแบบ (Timestamp / ISO / 'YYYY-MM-DD')
// (v1.0.2405) จำผลไว้ — สรุปทีม (teamToday) เรียก buildMyDay ทีละเซลส์ วนลูกค้าทั้งหมดซ้ำหลายรอบ แปลงวันที่เดิมซ้ำเป็นหมื่นครั้ง
const _bd = new Map(), _dn = new Map()
const memo = (m, k, f) => { let v = m.get(k); if (v === undefined) { if (m.size > 20000) m.clear(); v = f(); m.set(k, v) } return v }
export function bangkokDate(v) {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  const key = typeof v === 'string' ? v : typeof v?.seconds === 'number' ? 's' + v.seconds : null
  const calc = () => { const d = toDate(v); return d ? new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10) : '' }
  return key === null ? calc() : memo(_bd, key, calc)
}
const dayNum = s => memo(_dn, s, () => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000 })
export const daysBetween = (from, to) => dayNum(to) - dayNum(from)
const custName = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ไม่มีชื่อ'

// mine(ownerName, rec) → true ถ้าเป็นงานที่ผู้ใช้คนนี้ควรเห็น (หน้าเพจส่ง scopeIncludesRecord + ตัวกรองเซลส์มาให้)
export function buildMyDay({ customers = [], followups = [], bookings = [], testDrives = [], appointments = [], lineThreads = [] }, { today, mine = () => true }) {
  const alive = rows => (rows || []).filter(r => r && !r.deleted)
  const out = { followups: [], stale: [], newLeads: [], income: [], stuck: [], deliveries: [], testDrives: [], appts: [], finance: [], unscheduled: [] }

  const custById = new Map((customers || []).map(c => [c.id, c]))
  alive(followups)
    .filter(f => f.status === 'pending' && f.dueDate && f.dueDate <= today && mine(f.salesperson, f))
    .filter(f => {
      // นัดติดตาม Lead อัตโนมัติของลูกค้าที่จองแล้ว/เสียดีลแล้ว ไม่ต้องทำต่อ
      // (v1.0.1917) นัดโทรถามผลใบเสนอราคาก็เหมือนกัน — ลูกค้าจองแล้ว (Sheet) ไม่ต้องโทรถามผลอีก
      if (!f.autoLead && !f.sourceQuotationId) return true
      const c = custById.get(f.customerId)
      return !(c && (c.deleted || c.isLost || !['lead', 'pp'].includes(c.stage)))
    })
    .forEach(f => out.followups.push({ ...f, late: daysBetween(f.dueDate, today) }))

  alive(customers).filter(c => (c.stage === 'lead' || c.stage === 'pp') && !c.isLost && mine(c.assignedTo, c)).forEach(c => {
    const created = bangkokDate(c.createdAt)
    if (created === today) { out.newLeads.push({ ...c, name: custName(c) }); return }
    // (v1.0.1195) ลีดที่เข้ามาเมื่อวาน/เมื่อวานซืน (เช่นสแกน QR ตอนกลางคืน) และยังไม่มีใครติดต่อเลย — เดิมหายจากหน้านี้จนครบ 3 วันถึงขึ้น "เงียบ"
    // เฉพาะลีดที่เข้ามาเอง (autoLead: ฟอร์ม/QR/แชต/webhook) — ลีดที่เซลส์กรอกเองแปลว่าคุยกับลูกค้ามาแล้ว
    const waitDays = c.autoLead === true && created && !c.lastContactAt ? daysBetween(created, today) : 0
    if (waitDays >= 1 && waitDays < STALE_LEAD_DAYS) { out.newLeads.push({ ...c, name: custName(c), waitDays }); return }
    const last = [c.lastContactAt, c.updatedAt, c.stageChangedAt, c.createdAt].map(bangkokDate).filter(Boolean).sort().pop()
    if (last && daysBetween(last, today) >= STALE_LEAD_DAYS) out.stale.push({ ...c, name: custName(c), days: daysBetween(last, today) })
  })

  // (v1.0.1208) ลูกค้าเดิมที่กรอกฟอร์ม/สแกน QR/ส่งลีดเข้ามาอีกครั้ง (worker ติด reEnquiredAt) ภายใน 3 วัน และยังไม่มีใครติดต่อหลังจากนั้น
  // ลูกค้าที่กลับมาเองคือคนที่พร้อมคุยที่สุด — รวมลูกค้าที่เสียดีลไปแล้วด้วย (ทักกลับมา = เปลี่ยนใจได้)
  out.returning = alive(customers).filter(c => {
    const at = toDate(c.reEnquiredAt)
    if (!at || !mine(c.assignedTo, c)) return false
    const day = bangkokDate(at)
    if (!day || daysBetween(day, today) > RETURNING_DAYS - 1 || day > today) return false
    const contacted = toDate(c.lastContactAt)
    return !(contacted && contacted.getTime() > at.getTime())
  }).map(c => ({ ...c, name: custName(c), backDays: daysBetween(bangkokDate(c.reEnquiredAt), today) }))
    .sort((a, b) => String(toDate(b.reEnquiredAt)?.toISOString()).localeCompare(String(toDate(a.reEnquiredAt)?.toISOString())))
  const back = new Set(out.returning.map(c => c.id))
  if (back.size) {
    out.newLeads = out.newLeads.filter(c => !back.has(c.id))
    out.stale = out.stale.filter(c => !back.has(c.id))
  }

  const thisMonth = today.slice(0, 7)
  // (v1.0.1580) ค่าปกติของแต่ละบริษัทไฟแนนซ์ (ทั้งร้าน) — รอนานกว่าปกติบอกใน why
  const finSpeed = finApproveDays(alive(bookings), today)
  alive(bookings).filter(b => mine(b.salesName, b)).forEach(b => {
    const dd0 = (b.deliveryDate || '').slice(0, 10)
    // รถพร้อมส่ง (รอส่งมอบ/ตัดตัวเลขแล้ว) แต่ยังไม่ได้นัดวันส่งมอบ หรือวันนัดผ่านไปแล้ว → ต้องโทรนัดลูกค้า
    if (UNSCHEDULED_STATUSES.includes(b.status) && !(/^\d{4}-\d{2}-\d{2}$/.test(dd0) && dd0 >= today)) {
      out.unscheduled.push({ ...b, missed: /^\d{4}-\d{2}-\d{2}$/.test(dd0) })
    }
    // นัดส่งมอบที่กำลังจะถึง — รวม "ตัดตัวเลขรอส่งมอบ" (ยังไม่ได้ส่งรถจริง) ด้วย
    const dd = (b.deliveryDate || '').slice(0, 10)
    if (b.status !== 'ส่งมอบแล้ว' && !CANCELLED.includes(b.status) && /^\d{4}-\d{2}-\d{2}$/.test(dd) && daysBetween(today, dd) >= 0 && daysBetween(today, dd) <= UPCOMING_DELIVERY_DAYS) {
      out.deliveries.push({ ...b, inDays: daysBetween(today, dd) })
    }
    if (DELIVERED_STATUSES.includes(b.status)) {
      if ((b.cutDate || b.actualDeliveryDate || '').startsWith(thisMonth) && needsIncome(b)) out.income.push(b)
      return
    }
    if (CANCELLED.includes(b.status)) return
    // ไฟแนนซ์: ยื่นแล้วรอผลเกิน FINANCE_WAIT_DAYS วัน (นับจากวันยื่น ถ้าไม่มีนับจากวันจอง) หรือไม่ผ่านแต่ยังไม่ถอนจอง
    const sent = /^\d{4}-\d{2}-\d{2}/.test(b.submitDate || '') ? b.submitDate.slice(0, 10) : (b.bookingDate || '').slice(0, 10)
    // รอรถ/รอส่งมอบ = ไฟแนนซ์ผ่านแล้วเสมอ (isFinancePassed) แม้ช่องสถานะไฟแนนซ์ยังค้าง "รอผล"
    const finBefore = out.finance.length
    if (!isFinancePassed(b)) {
      if (b.finStatus === 'ไม่ผ่าน') out.finance.push({ ...b, rejected: true, days: sent ? daysBetween(sent, today) : 0 })
      else if ((b.finStatus === 'รอผล' || b.status === 'รอผลไฟแนนซ์') && /^\d{4}-\d{2}-\d{2}$/.test(sent) && daysBetween(sent, today) >= FINANCE_WAIT_DAYS) {
        out.finance.push({ ...b, rejected: false, days: daysBetween(sent, today), usual: finSlowNote(finSpeed, b.financeCo, daysBetween(sent, today)) })
      }
    }
    // ใบจองที่ขึ้นในหัวข้อไฟแนนซ์แล้ว ไม่ต้องขึ้นซ้ำใน "ใบจองค้าง" (เดิมคนเดียวนับ 2 ครั้ง)
    const bd = (b.bookingDate || '').slice(0, 10)
    if (out.finance.length === finBefore && /^\d{4}-\d{2}-\d{2}$/.test(bd) && daysBetween(bd, today) >= STUCK_BOOKING_DAYS) out.stuck.push({ ...b, days: daysBetween(bd, today) })
  })

  // นัดทดลองขับวันนี้ที่ยังไม่จบ (ผู้ดูแล = staff ของนัด)
  alive(testDrives)
    .filter(t => (t.date || '').slice(0, 10) === today && ['scheduled', 'confirmed', 'in_progress'].includes(t.status || 'scheduled') && mine(t.staff, t))
    .forEach(t => out.testDrives.push(t))
  out.testDrives.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))
  // (v1.0.1863) ทดลองขับ 1–7 วันที่แล้วที่ยังไม่บันทึกผล (ไม่นับรวมงานค้าง — เป็นงานเอกสาร)
  out.tdNoResult = alive(testDrives)
    .filter(t => { const d = (t.date || '').slice(0, 10); if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d >= today) return false; const ago = daysBetween(d, today); return ago >= 1 && ago <= 7 && ['scheduled', 'confirmed', 'in_progress'].includes(t.status || 'scheduled') && !t.result && mine(t.staff, t) })
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))

  // (v1.0.1012) นัดลูกค้าเข้าโชว์รูมวันนี้ที่ลูกค้ายังไม่มา (หน้านัดหมายโชว์รูม · ผู้ดูแล = salesperson)
  alive(appointments)
    .filter(a => (a.date || '').slice(0, 10) === today && ['scheduled', 'confirmed'].includes(a.status || 'scheduled') && mine(a.salesperson, a))
    .forEach(a => out.appts.push(a))
  out.appts.sort((a, b) => String(a.time || '').localeCompare(String(b.time || '')))

  // (v1.0.1026) ลูกค้าของฉันทัก LINE OA มายังไม่มีใครตอบ (จับห้องแชตกับลูกค้าจาก lineUserId)
  const byLine = new Map(alive(customers).filter(c => c.lineUserId).map(c => [c.lineUserId, c]))
  out.lineWaiting = alive(lineThreads)
    .filter(t => t.platform === 'line' && t.unread && t.lastDirection === 'in' && byLine.has(t.userId))
    .map(t => ({ t, c: byLine.get(t.userId) }))
    .filter(({ c }) => !c.isLost && mine(c.assignedTo, c))
    .map(({ t, c }) => ({ id: t.id, customerId: c.id, name: custName(c), text: t.lastText || '', at: t.lastAt || null, owner: c.assignedTo || '' }))

  // นัดพรุ่งนี้ (ไว้วางแผน ไม่นับเป็นงานค้าง)
  const tomorrow = new Date((dayNum(today) + 1) * 86400000).toISOString().slice(0, 10)
  out.tomorrow = alive(followups).filter(f => f.status === 'pending' && String(f.dueDate || '').slice(0, 10) === tomorrow && mine(f.salesperson, f)).length

  // ลูกค้า Hot ที่ยังไม่มีนัดติดตามเลย — โอกาสปิดสูงแต่ไม่มีแผนต่อ (ไม่นับเป็นงานค้าง)
  const planned = new Set(alive(followups).filter(f => f.status === 'pending' && f.customerId).map(f => f.customerId))
  out.hotNoPlan = alive(customers).filter(c => c.temperature === 'hot' && !c.isLost && ['lead', 'pp'].includes(c.stage) && !planned.has(c.id) && mine(c.assignedTo, c))
    .map(c => ({ ...c, name: custName(c) }))

  // ลองติดต่อใหม่ (ไม่นับเป็นงานค้าง — เป็นโอกาสเพิ่ม)
  out.revisit = alive(customers).filter(c => c.isLost && !back.has(c.id) && mine(c.assignedTo, c)).map(c => {
    const lost = bangkokDate(c.lostAt)
    if (!lost) return null
    const days = daysBetween(lost, today)
    if (days < REVISIT_MIN_DAYS || days > REVISIT_MAX_DAYS) return null
    if (!REVISIT_REASONS.includes(classifyLostReason(c.lostReason))) return null
    if (bangkokDate(c.lastContactAt) > lost) return null
    return { ...c, name: custName(c), days }
  }).filter(Boolean).sort((a, b) => a.days - b.days)

  out.followups.sort((a, b) => b.late - a.late || String(a.time || '99').localeCompare(String(b.time || '99'))) // (v1.0.2001) วันเดียวกัน เรียงตามเวลานัด
  // ลูกค้าคนเดียวมีหลายนัดค้าง (เช่น นัดซ้ำจากหลายหน้า) → แสดงแถวเดียว (นัดที่เลยนานสุด) และเก็บ id นัดอื่นไว้ใน also
  // กด ✅ ทำแล้วครั้งเดียวปิดได้ทุกนัดของคนนั้น ไม่ต้องกดซ้ำหลายแถว
  const fuByCust = new Map()
  out.followups = out.followups.filter(f => {
    // นัดจากทดลองขับบางอันไม่มี customerId แต่มีเบอร์ — ใช้เบอร์แทน
    const tel = String(f.phone || '').replace(/\D/g, '')
    const key = f.customerId || (tel.length >= 9 ? 'tel:' + tel : '')
    if (!key) return true
    const first = fuByCust.get(key)
    if (!first) { fuByCust.set(key, f); f.also = []; return true }
    first.also.push(f.id); if (!first.draft && f.draft) first.draft = f.draft; return false // (v1.0.2673) ข้อความที่ AI ร่างไว้ไม่หาย
  })
  // ลูกค้า Hot ขึ้นก่อน (โอกาสปิดสูงสุด) แล้วค่อยเรียงตามจำนวนวันที่เงียบ
  out.stale.sort((a, b) => Number(b.temperature === 'hot') - Number(a.temperature === 'hot') || b.days - a.days)
  out.stuck.sort((a, b) => b.days - a.days)
  out.finance.sort((a, b) => Number(b.rejected) - Number(a.rejected) || b.days - a.days)
  out.deliveries.sort((a, b) => a.inDays - b.inDays)
  // (v1.0.1557) ขั้นเตรียมส่งมอบที่ยังขาด (เฉพาะช่องที่ร้านกรอกใน Sheet จริง)
  { const steps = usedSteps(bookings, PREP_STEPS); out.deliveries.forEach(b => { b.prepMissing = steps.length ? stepStatus(b, steps).missing : []; b.prepLate = steps.length ? lateSteps(b, steps, b.inDays) : [] }) }
  // (v1.0.1574) ป้ายขาวมาแล้วแต่ยังไม่แจ้งลูกค้า (เฉพาะร้านที่ใช้ช่อง "แจ้งลูกค้า" ใน Sheet) — รับรถใน 180 วัน
  {
    const yY = v => /^(?:Y|YES|TRUE|✓)$/i.test(String(v ?? '').trim())
    const live = alive(bookings)
    out.plateCall = live.some(b => yY(b.customerNotified)) ? live.filter(b => mine(b.salesName, b) && b.status === 'ส่งมอบแล้ว' && String(b.whitePlate || '').trim() && !yY(b.customerNotified) && !yY(b.whitePlateReceived))
      .filter(b => { const d = String(b.actualDeliveryDate || b.cutDate || b.deliveryDate || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) && daysBetween(d, today) <= 180 }) : []
  }
  // (v1.0.1621) งานหลังส่งมอบของฉันที่เกินกำหนด (ส่งมอบใน DMS / จดทะเบียน / ป้ายขาว …) — ป้ายขาวมาแล้วแจ้งลูกค้าอยู่ใน plateCall แยกแล้ว
  try { out.afterLate = afterDeliveryRows(bookings, { today, keep: b => mine(b.salesName, b) }).rows.filter(r => r.late.length) } catch { out.afterLate = [] }
  // ลูกค้าของฉันที่ติดต่อแล้ววันนี้ (ทุกสถานะ) — ให้กำลังใจ/วัดกิจกรรมของวัน
  out.contactedToday = alive(customers).filter(c => bangkokDate(c.lastContactAt) === today && mine(c.assignedTo, c)).length
  out.total = out.followups.length + out.stale.length + out.income.length + out.stuck.length + out.finance.length + out.unscheduled.length
  return out
}

// "ทำ 3 อย่างนี้ก่อน" — จัดลำดับงานทั้งหมดของวันจากผลของ buildMyDay ให้เหลือไม่กี่อย่างที่สำคัญที่สุด
// เกณฑ์: Lead ใหม่ (ยิ่งโทรเร็วยิ่งปิดได้) > ส่งมอบวันนี้ > ลูกค้า Hot > นัดที่เลยกำหนด > ไฟแนนซ์ไม่ผ่าน > ที่เหลือ
// คืน [{ key, icon, title, why, score, customerId?, bookingId?, phone? }] เรียงคะแนนมากไปน้อย ไม่ซ้ำลูกค้า
// short: true = ใช้ชื่อต้นอย่างเดียว (ไว้ส่งให้ AI ไม่ต้องรู้นามสกุล)
export function topPriorities(d, limit = 3, { short = false } = {}) {
  const items = []
  const add = (it) => items.push(it)
  const nm = r => {
    const n = String((short ? r.firstName : '') || r.name || r.customerName || r.custName || 'ลูกค้า').trim()
    return short ? n.split(/\s+/)[0] : n
  }
  const car = b => carOf(b)
  ;(d.newLeads || []).forEach(c => add({ key: 'new:' + c.id, icon: '🧲', title: `โทรหา Lead ใหม่ ${nm(c)}`, why: `${c.waitDays ? `เข้ามา${c.waitDays === 1 ? 'เมื่อวาน' : ` ${c.waitDays} วันก่อน`} ยังไม่มีใครติดต่อ` : `เข้ามาวันนี้${leadWait(c) ? ` (${leadWait(c).label})` : ''}`}${c.interestedModel ? ` สนใจ ${c.interestedModel}` : ''} · โทรภายในชั่วโมงแรกโอกาสปิดสูงสุด`, score: c.lastContactAt && bangkokDate(c.lastContactAt) === bangkokDate(c.createdAt) ? 20 : 100, customerId: c.id, phone: c.phone }))
  ;(d.returning || []).forEach(c => add({ key: 'back:' + c.id, icon: '📣', title: `โทรกลับ ${nm(c)} (ลูกค้าเดิมทักมาอีกครั้ง)`, why: `${c.backDays ? (c.backDays === 1 ? 'ทักมาเมื่อวาน' : `ทักมา ${c.backDays} วันก่อน`) : 'ทักมาวันนี้'}${c.reEnquiredModel || c.interestedModel ? ` สนใจ ${c.reEnquiredModel || c.interestedModel}` : ''} · ลูกค้าที่กลับมาเองพร้อมคุยที่สุด`, score: 98 - Math.min(6, (c.backDays || 0) * 3), customerId: c.id, phone: c.phone }))
  ;(d.lineWaiting || []).forEach(w => add({ key: 'line:' + w.id, icon: '💬', title: `ตอบ LINE ${nm(w)}`, why: `ทักมายังไม่มีใครตอบ${w.text ? `: "${String(w.text).slice(0, 40)}"` : ''}`, score: 88, customerId: w.customerId, lineThread: w.id }))
  ;(d.deliveries || []).filter(b => b.inDays > 0 && b.inDays <= 3 && (b.prepMissing || []).length).forEach(b => add({ key: 'prep:' + b.id, icon: '🧾', title: `เตรียมส่งมอบ ${nm(b)} (${b.inDays === 1 ? 'พรุ่งนี้' : `อีก ${b.inDays} วัน`})`, why: (b.prepLate || []).length ? `⛔ เลยกำหนด: ${b.prepLate.join(', ')}` + (b.prepMissing.length > b.prepLate.length ? ` · ยังขาด: ${b.prepMissing.filter(m => !b.prepLate.includes(m)).join(', ')}` : '') : `ยังขาด: ${b.prepMissing.join(', ')}`, score: ((b.prepLate || []).length ? 94 : 92) - b.inDays, bookingId: b.id }))
  ;(d.deliveries || []).filter(b => b.inDays === 0).forEach(b => add({ key: 'dlv:' + b.id, icon: '🚗', title: `ส่งมอบรถ ${nm(b)} วันนี้`, why: `${car(b) || 'รถ'}${b.deliveryTime ? ` เวลา ${b.deliveryTime}` : ''} · ${(b.prepMissing || []).length ? `⚠️ ยังขาด: ${b.prepMissing.join(', ')}` : 'เช็กรถและเอกสารให้พร้อม'}`, score: 95, bookingId: b.id, phone: b.phone || b.custPhone }))
  ;(d.afterLate || []).forEach(r => add({ key: 'after:' + r.b.id, icon: '📄', title: `งานหลังส่งมอบ ${nm(r.b)}`, why: `⛔ เกินกำหนด: ${r.late.join(', ')} · ส่งมอบมา ${r.days} วัน`, score: 50, bookingId: r.b.id }))
  ;(d.plateCall || []).forEach(b => add({ key: 'plate:' + b.id, icon: '🪪', title: `แจ้ง ${nm(b)} มารับป้ายขาว`, why: `ป้าย ${String(b.whitePlate).trim()} มาแล้ว ยังไม่ได้แจ้งลูกค้า`, score: 55, bookingId: b.id, phone: b.phone || b.custPhone }))
  ;(d.hotNoPlan || []).forEach(c => add({ key: 'hot:' + c.id, icon: '🔴', title: `นัดลูกค้า Hot ${nm(c)}`, why: 'สนใจมากแต่ยังไม่มีนัดครั้งถัดไป', score: 90, customerId: c.id, phone: c.phone }))
  ;(d.followups || []).forEach(f => add({ key: 'fu:' + f.id, icon: '📞', title: `ติดต่อ ${nm(f)}`, why: `${f.purpose || 'นัดติดตาม'}${f.late > 0 ? ` · เลยกำหนด ${f.late} วัน` : ' · ครบกำหนดวันนี้'}`, score: 78 + Math.min(10, f.late || 0), customerId: f.customerId, phone: f.phone }))
  ;(d.finance || []).forEach(b => add({ key: 'fin:' + b.id, icon: '🏦', title: b.rejected ? `หาไฟแนนซ์ใหม่ให้ ${nm(b)}` : `ตามผลไฟแนนซ์ ${nm(b)}`, why: b.rejected ? 'ไฟแนนซ์ไม่ผ่าน ลูกค้ายังรอรถอยู่' : `รอผลมา ${b.days} วันแล้ว${b.usual ? ` (${b.financeCo} ${b.usual})` : ''}`, score: b.rejected ? 76 : 60 + Math.min(10, b.days || 0), bookingId: b.id, phone: b.phone || b.custPhone }))
  ;(d.unscheduled || []).forEach(b => add({ key: 'uns:' + b.id, icon: '📆', title: `โทรนัดวันส่งมอบ ${nm(b)}`, why: b.missed ? 'เลยวันนัดเดิมแล้ว' : 'รถพร้อมแต่ยังไม่มีวันนัด', score: b.missed ? 74 : 68, bookingId: b.id, phone: b.phone || b.custPhone }))
  ;(d.stale || []).forEach(c => add({ key: 'stl:' + c.id, icon: '⏰', title: c.temperature === 'hot' ? `ทักลูกค้า Hot ${nm(c)}` : `ทักลูกค้าที่เงียบไป ${nm(c)}`, why: `ไม่ได้คุยมา ${c.days} วัน${c.interestedModel ? ` · สนใจ ${c.interestedModel}` : ''}`, score: (c.temperature === 'hot' ? 85 : 40) + Math.min(10, c.days || 0), customerId: c.id, phone: c.phone }))
  ;(d.income || []).forEach(b => add({ key: 'inc:' + b.id, icon: '💰', title: `กรอกรายได้ ${nm(b)}`, why: 'ส่งมอบแล้วแต่รายงานรายได้ยังไม่ครบ', score: 45, bookingId: b.id }))
  ;(d.stuck || []).forEach(b => add({ key: 'stk:' + b.id, icon: '⏳', title: `เคลียร์ใบจอง ${nm(b)}`, why: `ค้างมา ${b.days} วัน · ${b.status || ''}`.trim(), score: 30 + Math.min(10, Math.floor((b.days || 0) / 7)), bookingId: b.id, phone: b.phone || b.custPhone }))
  items.sort((a, b) => b.score - a.score)
  const seen = new Set()
  const out = []
  for (const it of items) {
    const who = it.customerId || it.bookingId || it.key
    if (seen.has(who)) continue
    seen.add(who)
    // ลูกค้าคนเดียวกันที่ทัก LINE รอตอบอยู่ด้วย (เช่น Lead ใหม่ที่ทักมาทาง LINE) → งานนี้มีปุ่ม 💬 ตอบ ด้วย
    const lw = it.customerId && (d.lineWaiting || []).find(w => w.customerId === it.customerId)
    out.push(lw && !it.lineThread ? { ...it, lineThread: lw.id } : it)
    if (out.length >= limit) break
  }
  return out
}

// ข้อความสั้นสำหรับอ่านออกเสียง (ปุ่ม 🔊 ฟังงานวันนี้) — ฟังตอนขับรถได้ ไม่ต้องดูจอ
export function spokenBriefing(d, name = '') {
  const top = topPriorities(d, 3, { short: true })
  const hi = `สวัสดีครับ${name ? 'คุณ' + name : ''}`
  if (!d.total) return `${hi} วันนี้ไม่มีงานค้างเลยครับ เยี่ยมมาก`
  const parts = [`${hi} วันนี้มีงานค้าง ${d.total} รายการ`]
  if (d.contactedToday) parts.push(`ติดต่อลูกค้าไปแล้ว ${d.contactedToday} ราย`)
  if (top.length) parts.push(`ควรเริ่มจาก ${top.map((t, i) => `ข้อ ${i + 1} ${t.title}`).join(' ')}`)
  if (d.tomorrow) parts.push(`พรุ่งนี้มีนัด ${d.tomorrow} ราย`)
  return parts.join(' ') + ' สู้ๆ ครับ'
}

// สรุปงานของวันเป็นข้อความสั้นๆ ให้ LAMI ใช้ตอบคำถาม "วันนี้ควรทำอะไร" — ใช้แค่ชื่อเล่น/ชื่อต้น ไม่มีเบอร์โทร
export function myDayDigest(d) {
  const lines = [
    `งานค้างทั้งหมด ${d.total || 0} รายการ · ติดต่อลูกค้าแล้ววันนี้ ${d.contactedToday || 0} ราย · พรุ่งนี้มีนัด ${d.tomorrow || 0} ราย`,
    `Lead ใหม่/ยังไม่ติดต่อ ${(d.newLeads || []).length} · นัดติดตามถึงกำหนด/เลยกำหนด ${(d.followups || []).length} · Lead เงียบเกิน ${STALE_LEAD_DAYS} วัน ${(d.stale || []).length} · ลูกค้า Hot ไม่มีนัด ${(d.hotNoPlan || []).length}`,
    `ไฟแนนซ์รอผล/ไม่ผ่าน ${(d.finance || []).length} · รถพร้อมส่งยังไม่นัด ${(d.unscheduled || []).length} · ส่งมอบ 7 วันข้างหน้า ${(d.deliveries || []).length} · ยังไม่กรอกรายได้ ${(d.income || []).length}`,
  ]
  // (v1.0.1013) นัดลูกค้าวันนี้ (ทดลองขับ + เข้าโชว์รูม) เรียงตามเวลา
  const appts = [
    ...(d.testDrives || []).map(t => ({ time: t.time, text: `ทดลองขับ ${t.customerName || 'ลูกค้า'}${t.model ? ` (${t.model})` : ''}` })),
    ...(d.appts || []).map(a => ({ time: a.time, text: `เข้าโชว์รูม ${a.custName || 'ลูกค้า'}${a.interestedIn ? ` (${a.interestedIn})` : ''}` })),
  ].sort((x, y) => String(x.time || '').localeCompare(String(y.time || '')))
  if ((d.returning || []).length) lines.push(`ลูกค้าเดิมทักกลับมา รอโทรกลับ ${d.returning.length} ราย: ${d.returning.slice(0, 5).map(c => String(c.name || 'ลูกค้า').split(/\s+/)[0]).join(', ')}`)
  if ((d.lineWaiting || []).length) lines.push(`ลูกค้าทัก LINE รอตอบ ${d.lineWaiting.length} ราย: ${d.lineWaiting.slice(0, 5).map(w => String(w.name || 'ลูกค้า').split(/\s+/)[0]).join(', ')}`)
  if (appts.length) lines.push(`นัดลูกค้าวันนี้ ${appts.length} ราย: ${appts.slice(0, 6).map(x => `${x.time ? x.time + ' ' : ''}${x.text}`).join(' · ')}`)
  const top = topPriorities(d, 5, { short: true })
  if (top.length) {
    lines.push('งานที่ควรทำก่อน (ระบบจัดลำดับแล้ว):')
    top.forEach((t, i) => lines.push(`${i + 1}. ${t.title} — ${t.why}`))
  }
  return lines.join('\n')
}

// สรุปทีมวันนี้ (หัวหน้า/เจ้าของ) — ต่อคน: งานค้าง, ติดต่อลูกค้าแล้ววันนี้, Lead ใหม่ที่ยังไม่ได้ติดต่อ
// same(a, b) = เทียบชื่อแบบเดียวกับหน้าเพจ (normName) — เรียงคนที่งานค้างมากสุดก่อน
export function teamToday(data, { today, names = [], same = (a, b) => String(a || '').trim() === String(b || '').trim(), allowed = () => true }) {
  return names.map(name => {
    const d = buildMyDay(data, { today, mine: (n, rec) => allowed(n, rec) && same(n, name) })
    const newUntouched = d.newLeads.filter(c => bangkokDate(c.lastContactAt) !== today).length
    return { name, total: d.total, contacted: d.contactedToday, newUntouched, back: (d.returning || []).length }
  }).filter(r => r.total || r.contacted || r.newUntouched || r.back)
    .sort((a, b) => b.total + b.newUntouched + b.back - (a.total + a.newUntouched + a.back) || a.name.localeCompare(b.name, 'th'))
}

// Lead ใหม่วันนี้: รอมากี่นาทีแล้ว (ยิ่งโทรเร็วยิ่งปิดได้) — คืน null ถ้าติดต่อแล้วหรือไม่มีเวลาสร้าง
// level: ok (< 15 นาที) / warn (< 60 นาที) / late (ชั่วโมงขึ้นไป)
export function leadWait(c, now = Date.now()) {
  const created = toDate(c.createdAt)
  if (!created) return null
  const contacted = toDate(c.lastContactAt)
  if (contacted && contacted.getTime() > created.getTime() + 60000) return null
  const mins = Math.max(0, Math.floor((now - created.getTime()) / 60000))
  const label = mins < 1 ? 'เพิ่งเข้ามา' : mins < 60 ? `รอ ${mins} นาที` : mins < 1440 ? `รอ ${Math.floor(mins / 60)} ชม.${mins % 60 ? ` ${mins % 60} นาที` : ''}` : `รอ ${Math.floor(mins / 1440)} วัน${Math.floor(mins % 1440 / 60) ? ` ${Math.floor(mins % 1440 / 60)} ชม.` : ''}`
  return { mins, label, level: mins < 15 ? 'ok' : mins < 60 ? 'warn' : 'late' }
}
