// (v1.0.1701) ศูนย์บัญชาการ — ใบจองแต่ละใบ "ค้างอยู่ที่ฝ่ายไหน" ในหน้าจอเดียว
// ขั้นงานเรียงตามลำดับจริงของการขายรถ 1 คัน แต่ละขั้นมีฝ่ายเจ้าของ:
//   ขาย (ข้อมูลครบ) → ธุรการ (คีย์ระบบแบรนด์/เว็บดีลเลอร์) → การเงิน (ไฟแนนซ์/ซื้อสด) → สต็อก (ผูกรถ)
//   → ธุรการส่งมอบ (เตรียมส่งมอบ) → ขาย (ส่งมอบ) → ทะเบียน (งานหลังส่งมอบ)
// ใช้ข้อมูลช่องเดิมในใบจองทั้งหมด (ไม่มีช่องใหม่) · ฟังก์ชันล้วน ไม่แตะฐานข้อมูล
import { isCashBooking } from './finance.js'
import { isCancelled, isDelivered, deliveredMonth } from './bookingStatus.js'
import { PREP_STEPS, AFTER_STEPS, stepDone, usedSteps, lateSteps, applyStepDeadlines, PREP_DEFAULT_DUE, AFTER_DEFAULT_DUE } from './deliveryPrep.js'
import { portalStatusLabel, isKeyedBooking } from './deepalPortal.js'
import { dmy } from './format.js'

export const DEPTS = {
  sales: { label: 'ขาย', icon: '🧑‍💼' },
  admin: { label: 'ธุรการ/คีย์ระบบ', icon: '🗂️' },
  finance: { label: 'การเงิน/ไฟแนนซ์', icon: '🏦' },
  stock: { label: 'สต็อกรถ', icon: '📦' },
  prep: { label: 'เตรียมส่งมอบ', icon: '🧰' },
  registration: { label: 'ทะเบียน', icon: '🪪' },
}

const DAY = 86400000
// (v1.0.1725) กำหนดเวลา (วัน) ที่ใช้ตัดสินว่า "เลยกำหนด" — เจ้าของปรับได้ที่ ⚙️ ในศูนย์บัญชาการ (settings/command_sla)
export const CC_SLA_DEFAULT = { sales: 2, brand: 3, finance: 14, financeBeforeDelivery: 7, stockBeforeDelivery: 7 }
export const CC_SLA_FIELDS = [
  { k: 'sales', label: 'ข้อมูลลูกค้า/รถครบ ภายใน (วันหลังจอง)' },
  { k: 'brand', label: 'คีย์ระบบแบรนด์/เว็บดีลเลอร์ ภายใน (วันหลังจอง)' },
  { k: 'finance', label: 'ไฟแนนซ์ผ่าน ภายใน (วันหลังจอง)' },
  { k: 'financeBeforeDelivery', label: 'ไฟแนนซ์ต้องผ่านก่อนวันส่งมอบ (วัน)' },
  { k: 'stockBeforeDelivery', label: 'ผูกรถ (VIN/Allocate) ก่อนวันส่งมอบ (วัน)' },
]
let SLA = { ...CC_SLA_DEFAULT }
export const commandSla = () => ({ ...SLA })
// (v1.0.1726) ผู้รับผิดชอบแต่ละฝ่าย (ชื่อพนักงาน) — เจ้าของตั้งใน ⚙️ · ใช้ส่งแจ้งฝ่าย + LINE 09:00 คิวฝ่าย
let OWNERS = {}
const nm = n => String(n || '').toLowerCase().replace(/^คุณ/, '').replace(/[\s.]/g, '')
export const deptOwners = () => Object.fromEntries(Object.entries(OWNERS).map(([k, v]) => [k, [...v]]))
export const parseOwnerNames = v => [...new Set((Array.isArray(v) ? v : String(v || '').split(/[,،\n]+/)).map(x => String(x || '').trim()).filter(Boolean))].slice(0, 10)
// ฝ่ายที่คนนี้ดูแล: ตามตำแหน่ง (ROLE_DEPTS) + ที่ถูกตั้งชื่อไว้ (names = ชื่อทั้งหมดที่ใช้เรียกคนนี้)
export function deptsFor(role, names = []) {
  const keys = new Set((Array.isArray(names) ? names : [names]).map(nm).filter(Boolean))
  const out = new Set(ROLE_DEPTS[role] || [])
  for (const [d, list] of Object.entries(OWNERS)) if (DEPTS[d] && list.some(n => keys.has(nm(n)))) out.add(d)
  return Object.keys(DEPTS).filter(d => out.has(d))
}
// cfg = เอกสาร settings/command_sla { sla: {...}, prep: { allocated: 7, … }, after: { dmsDelivered: 2, … } }
export function applyCommandSla(cfg = {}) {
  const next = { ...CC_SLA_DEFAULT }
  for (const k of Object.keys(CC_SLA_DEFAULT)) { const n = Number(cfg?.sla?.[k]); if (cfg?.sla?.[k] !== '' && cfg?.sla?.[k] != null && Number.isInteger(n) && n >= 0 && n <= 365) next[k] = n }
  SLA = next
  OWNERS = Object.fromEntries(Object.keys(DEPTS).map(k => [k, parseOwnerNames(cfg?.owners?.[k])]).filter(([, v]) => v.length))
  applyStepDeadlines(cfg || {})
  return commandSla()
}
export { PREP_DEFAULT_DUE, AFTER_DEFAULT_DUE }
const dayNum = d => { const t = Date.parse(String(d || '').slice(0, 10) + 'T00:00:00Z'); return isNaN(t) ? null : Math.round(t / DAY) }
const between = (a, b) => { const x = dayNum(a), y = dayNum(b); return x == null || y == null ? null : y - x }
const isDeepal = b => /deepal/i.test(String(b.brand || '')) || /LUMIN|S05|S07|E07|L07|HUNTER|Q05|DEEPAL/i.test(String(b.model || ''))
const yes = v => String(v ?? '').trim().toUpperCase() === 'Y'
// สถานะใบจองที่บอกว่าผ่านขั้นนั้นมาแล้ว (ทีมเปลี่ยนสถานะแต่ไม่ได้กรอกช่องย่อย ก็ยังนับว่าผ่าน)
const FIN_PASSED = ['ผ่านไฟแนนซ์รอจอง', 'ผ่านไฟแนนซ์รอเบิก', 'ซื้อสดรอเบิกรถ', 'ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ']
const CAR_ARRIVED = ['ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ']
const cashOf = b => isCashBooking(b) || /ซื้อสด/.test(String(b.status || '')) || /ซื้อสด/.test(String(b.campaign || ''))

/**
 * ขั้นงานของใบจอง 1 ใบ → [{ key, label, dept, done, late, note }]
 * prepSteps/afterSteps = ขั้นที่ร้านใช้จริง (usedSteps) — ขั้นที่ไม่มีใครเคยกรอกไม่นับ
 */
export function bookingStages(b, today, { prepSteps = PREP_STEPS, afterSteps = AFTER_STEPS, useBrand = true } = {}) {
  const age = between(b.bookingDate || String(b.createdAt || '').slice(0, 10), today)
  const toDelivery = between(today, b.deliveryDate)
  const delivered = isDelivered(b)
  const cash = cashOf(b)
  const S = []
  const add = (key, label, dept, done, late, note = '') => S.push({ key, label, dept, done: !!done, late: !done && !!late, note })

  add('sales', 'ข้อมูลลูกค้า/รถครบ', 'sales', b.custName && b.phone && b.model && Number(b.price) > 0, age != null && age >= SLA.sales,
    !b.phone ? 'ยังไม่มีเบอร์ลูกค้า' : !Number(b.price) ? 'ยังไม่มีราคารถ' : !b.model ? 'ยังไม่ระบุรุ่น' : '')
  const keyed = isKeyedBooking(b)
  if (useBrand) add('brand', isDeepal(b) ? 'คีย์เว็บดีลเลอร์ DEEPAL' : 'คีย์ระบบแบรนด์ (DMS)', 'admin', keyed || delivered, age != null && age >= SLA.brand,
    b.dealerPortalStatus ? 'เว็บ: ' + portalStatusLabel(b.dealerPortalStatus) : '')
  const finOk = cash || b.finStatus === 'ผ่าน' || delivered || FIN_PASSED.includes(b.status)
  add('finance', cash ? 'ซื้อสด' : 'ไฟแนนซ์ผ่าน', 'finance', finOk, !finOk && ((age != null && age >= SLA.finance) || (toDelivery != null && toDelivery <= SLA.financeBeforeDelivery)),
    !finOk ? (b.finStatus ? 'สถานะ: ' + b.finStatus : /ไฟแนนซ์/.test(String(b.status || '')) ? String(b.status) : 'ยังไม่ยื่นไฟแนนซ์') + (b.financeCo ? ' · ' + b.financeCo : '') : '')
  add('stock', 'ผูกรถ (VIN/Allocate)', 'stock', !!String(b.vin || '').trim() || yes(b.allocated) || delivered || CAR_ARRIVED.includes(b.status), toDelivery != null && toDelivery <= SLA.stockBeforeDelivery)
  const prepMissing = delivered ? [] : prepSteps.filter(s => !stepDone(b, s))
  const prepLate = delivered ? [] : lateSteps(b, prepSteps, toDelivery)
  add('prep', 'เตรียมส่งมอบ', 'prep', !prepMissing.length, prepLate.length > 0,
    prepMissing.length ? 'ขาด: ' + prepMissing.map(s => s.label).join(', ') : '')
  add('deliver', 'ส่งมอบ', 'sales', delivered, toDelivery != null && toDelivery < 0,
    delivered ? '' : b.deliveryDate ? (toDelivery < 0 ? `เลยนัดมา ${-toDelivery} วัน` : toDelivery === 0 ? 'นัดวันนี้' : `นัดอีก ${toDelivery} วัน`) : 'ยังไม่นัดวันส่งมอบ')
  const afterMissing = afterSteps.filter(s => !stepDone(b, s))
  const sinceDelivery = delivered ? between(b.actualDeliveryDate || b.cutDate || b.deliveryDate, today) : null
  const afterLate = delivered && sinceDelivery != null && afterMissing.some(s => s.dueAfter != null && sinceDelivery > s.dueAfter)
  add('after', 'ทะเบียน/หลังส่งมอบ', 'registration', delivered && !afterMissing.length, afterLate,
    delivered && afterMissing.length ? 'ขาด: ' + afterMissing.map(s => s.label).join(', ') : '')
  return S
}

// (v1.0.1710) ขั้นปัจจุบันเริ่มเมื่อไหร่ (ประมาณจากวันที่ของขั้นก่อนหน้าที่มีบันทึก) → ใช้นับ "ค้างขั้นนี้กี่วัน"
const ymd = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
export function stageSince(b, key) {
  const booked = ymd(b.bookingDate) || ymd(b.createdAt)
  const sd = b.stepDates || {}
  const latest = (...xs) => xs.map(ymd).filter(Boolean).sort().pop() || ''
  switch (key) {
    case 'sales': case 'brand': return booked
    case 'finance': return latest(booked, b.submitDate) || booked
    case 'stock': return latest(booked, b.approveDate) || booked
    case 'prep': return latest(booked, b.approveDate, b.allocateDate, sd.allocated, sd.vin) || booked
    case 'deliver': return latest(booked, b.approveDate, b.allocateDate, ...Object.values(sd)) || booked
    case 'after': return latest(b.actualDeliveryDate, b.cutDate, b.deliveryDate) || booked
    default: return booked
  }
}

/**
 * แถวของศูนย์บัญชาการ: ใบจองที่ยังเดินอยู่ + ใบที่ส่งมอบแล้วแต่งานทะเบียนยังไม่จบ (ส่งมอบภายใน afterDays วัน)
 * แต่ละแถว: { b, stages, current (ขั้นแรกที่ยังไม่เสร็จ), dept, late, lateCount, age }
 */
export function commandRows(bookings = [], { today, afterDays = 60, isMine = () => true } = {}) {
  const live = (bookings || []).filter(b => b && !b.deleted && !isCancelled(b))
  const prepSteps = usedSteps(live, PREP_STEPS)
  const afterSteps = usedSteps(live, AFTER_STEPS)
  // ขั้น "คีย์ระบบแบรนด์" นับเฉพาะร้านที่ใช้ช่อง จองDMS หรือซิงก์เว็บดีลเลอร์แล้ว (ไม่งั้นทุกใบจะไปกองที่ธุรการ)
  const useBrand = live.some(b => yes(b.dmsBooked) || b.dealerPortalId)
  const rows = []
  for (const b of live) {
    if (!isMine(b)) continue
    if (isDelivered(b)) {
      const since = between(b.actualDeliveryDate || b.cutDate || b.deliveryDate, today)
      if (since == null || since > afterDays) continue
    }
    const stages = bookingStages(b, today, { prepSteps, afterSteps, useBrand })
    const current = stages.find(s => !s.done)
    if (!current) continue
    const lateList = stages.filter(s => s.late)
    rows.push({
      b, stages, current, dept: current.dept,
      late: lateList.length > 0, lateCount: lateList.length,
      age: between(b.bookingDate || String(b.createdAt || '').slice(0, 10), today),
      stuck: between(stageSince(b, current.key), today),
    })
  }
  // (v1.0.1739) 🔥 ด่วน ก่อน → เลยกำหนด → วันส่งมอบใกล้สุด → จองนานสุด
  return rows.sort((x, y) => (!!y.b.ccUrgent - !!x.b.ccUrgent) || (y.late - x.late) || String(x.b.deliveryDate || '9999').localeCompare(String(y.b.deliveryDate || '9999')) || ((y.age || 0) - (x.age || 0)))
}

// จำนวนงานค้างต่อฝ่าย (นับตามขั้นปัจจุบันของแต่ละใบ) + ที่เลยกำหนด
export function deptCounts(rows = []) {
  const c = {}
  for (const k of Object.keys(DEPTS)) c[k] = { n: 0, late: 0 }
  for (const r of rows) { const o = c[r.dept] || (c[r.dept] = { n: 0, late: 0 }); o.n++; if (r.current.late) o.late++ }
  return c
}

// ข้อความสรุปงานค้างของฝ่าย สำหรับวางในกลุ่ม LINE ทีม (ชื่อต้นลูกค้าเท่านั้น ไม่มีเบอร์)
export function deptBriefText(rows = [], dept, { today = '', max = 25 } = {}) {
  const mine = rows.filter(r => !dept || r.dept === dept)
  const d = DEPTS[dept]
  const head = `${d ? d.icon + ' งานค้างฝ่าย' + d.label : '🛰️ งานค้างทุกฝ่าย'}${today ? ' (' + today.slice(8, 10) + '/' + today.slice(5, 7) + ')' : ''} — ${mine.length} ใบ${mine.some(r => r.current.late) ? ` · ⚠️ เลยกำหนด ${mine.filter(r => r.current.late).length}` : ''}`
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  const lines = mine.slice(0, max).map(r => {
    const b = r.b
    return `${b.ccUrgent ? '🔥' : r.current.late ? '⚠️' : '•'} ${b.bookingNo || '-'} ${first(b.custName)} · ${b.model || '-'}${b.salesName ? ' · ' + b.salesName : ''} → ${r.current.label}${r.current.note ? ' (' + r.current.note + ')' : ''}${r.stuck ? ` · ค้าง ${r.stuck} วัน` : ''}`
  })
  return [head, ...lines, ...(mine.length > max ? [`…และอีก ${mine.length - max} ใบ`] : [])].join('\n')
}

// (v1.0.1702) บรรทัดสรุปในข้อความ LINE 09:00 ของเจ้าของ: งานค้างรายฝ่าย + ลิงก์ศูนย์บัญชาการ
// (v1.0.1728) logs = delivery_forecast_log ล่าสุด → ใส่ ▲▼ เทียบสัปดาห์ก่อน (ไม่มีภาพเก็บไว้ = ไม่ใส่)
export function commandMorningLine(bookings = [], today, appUrl = '', logs = null) {
  const rows = commandRows(bookings, { today })
  if (!rows.length) return ''
  const c = deptCounts(rows)
  const prev = logs ? prevDeptCounts(logs, today) : null
  const tm = (now, before) => { const m = prev ? trendMark(now, before) : ''; return m && m !== '=' ? ' ' + m : '' }
  const parts = Object.entries(c).filter(([, v]) => v.n).sort((a, b) => b[1].n - a[1].n)
    .map(([k, v]) => `${DEPTS[k].icon} ${DEPTS[k].label} ${v.n}${tm(v.n, prev?.counts[k])}${v.late ? ` (⚠️${v.late})` : ''}`)
  // (v1.0.1736) + รถที่นัดส่งมอบใน 3 วันแต่ยังไม่พร้อม
  const risk = deliveryRiskText(deliveryRisks(rows, today), { max: 5 })
  return `🛰️ งานค้างรายฝ่าย ${rows.length} ใบ${prev ? `${tm(rows.length, prev.counts.total) || ' ='} จาก${prev.weekAgo ? 'สัปดาห์ก่อน' : 'ภาพล่าสุด'}` : ''}: ${parts.join(' · ')}${risk ? '\n' + risk : ''}${appUrl ? `
👉 ${String(appUrl).replace(/\/$/, '')}/crm/command` : ''}`
}

// ชื่อฝ่ายที่พิมพ์ใน LINE → key ของ DEPTS ('' = ทุกฝ่าย, null = ไม่รู้จัก)
export function deptFromText(t) {
  const s = String(t || '').replace(/\s+/g, '')
  if (!s || /^(?:ทุก|ราย|แต่ละ)?(?:ฝ่าย|แผนก)?$/.test(s)) return ''
  if (/การเงิน|ไฟแนนซ์|ไฟแนน|บัญชี/.test(s)) return 'finance'
  if (/สต็อก|สต๊อก|สตอก|รถ/.test(s)) return 'stock'
  if (/ทะเบียน|ป้าย/.test(s)) return 'registration'
  if (/เตรียมส่งมอบ|ส่งมอบ|เตรียมรถ/.test(s)) return 'prep'
  if (/ธุรการ|คีย์|DMS|ดีลเลอร์/i.test(s)) return 'admin'
  if (/ขาย|เซลส์|เซล/.test(s)) return 'sales'
  return null
}

// (v1.0.1707) 📣 แจ้งฝ่าย — ส่งงานของใบจองไปให้ฝ่ายที่ค้าง (แจ้งเตือนในแอป + ผ่าน worker ถึงคนในฝ่าย)
// ฝ่าย → ผู้รับ: การเงิน = ตำแหน่ง finance · สต็อก = ผู้จัดการ · ขาย = เซลส์เจ้าของใบ
// ธุรการ/เตรียมส่งมอบ/ทะเบียน = ฉบับรวมที่เจ้าของ/แอดมินเห็น (ไม่มีตำแหน่งแยกในระบบ) · ทุกฝ่ายส่งถึงเซลส์เจ้าของใบด้วย
export function handoffTarget(dept, b = {}) {
  const seller = String(b.salesName || '').trim()
  const roles = dept === 'finance' ? ['finance'] : dept === 'stock' ? ['manager'] : []
  // (v1.0.1726) + ผู้รับผิดชอบฝ่ายที่เจ้าของตั้งชื่อไว้
  const names = [...new Set([seller, ...(OWNERS[dept] || [])].filter(Boolean))].slice(0, 10)
  return { roles, names }
}
// (v1.0.1795) 📢 ประกาศถึงฝ่าย/ทั้งทีม (เจ้าของ/ผู้จัดการ) — ในแอป + LINE ของคนที่ลงทะเบียน · ไม่เกี่ยวกับลูกค้า
const ANNOUNCE_ROLES = { sales: ['sales'], finance: ['finance'], stock: ['manager'], all: ['sales', 'finance', 'manager', 'hr', 'service'] }
export function announceTarget(dept = 'all') {
  const names = dept === 'all' ? [...new Set(Object.values(OWNERS).flat())] : (OWNERS[dept] || [])
  return { roles: ANNOUNCE_ROLES[dept] || [], names: names.filter(Boolean).slice(0, 30) }
}
export function announceMessage(dept = 'all', note = '', by = '') {
  const d = DEPTS[dept]
  return {
    title: `📢 ประกาศ${d ? 'ถึงฝ่าย' + d.label : 'ถึงทุกคน'}${by ? ' จาก ' + by : ''}`,
    body: String(note || '').trim().slice(0, 500),
    link: '/notifications',
    ...announceTarget(dept),
  }
}
// "ประกาศ ประชุม 10 โมง" (ทุกคน) · "ประกาศ ฝ่ายการเงิน ส่งเอกสารภายในวันนี้" · "ประกาศถึงเซลส์ …"
export function parseAnnounceCommand(text) {
  const m = String(text || '').trim().match(/^ประกาศ\s*(?:ถึง)?\s*([\s\S]+)$/)
  if (!m) return null
  let rest = m[1].trim(), dept = 'all'
  const t = rest.match(/^(ทุกคน|ทั้งทีม|ทั้งร้าน|ฝ่าย\S+|แผนก\S+|เซลส์|เซลล์|ทีมขาย|การเงิน|ไฟแนนซ์|ธุรการ|สต็อก|ทะเบียน)\s+([\s\S]+)$/)
  if (t) { const d = /^(ทุกคน|ทั้งทีม|ทั้งร้าน)$/.test(t[1]) ? 'all' : deptFromText(t[1]); if (d || d === '') { dept = d || 'all'; rest = t[2].trim() } }
  if (rest.length < 2) return null
  return { dept, note: rest.slice(0, 500) }
}

export function handoffMessage(row, note = '') {
  const b = row.b, d = DEPTS[row.dept] || { icon: '📣', label: row.dept }
  const first = String(b.custName || 'ลูกค้า').trim().split(/\s+/)[0]
  return {
    title: `${b.ccUrgent ? '🔥 ด่วน · ' : ''}${d.icon} งานถึงฝ่าย${d.label}: ${b.bookingNo || ''} ${first}`.trim(),
    body: `${row.current.label}${row.current.note ? ' — ' + row.current.note : ''}${b.model ? ' · ' + b.model : ''}${b.salesName ? ' · เซลส์ ' + b.salesName : ''}${note ? '\n📝 ' + note : ''}`,
    link: '/crm/bookings?id=' + encodeURIComponent(b.id || ''),
  }
}
// แจ้งฝ่ายนี้ไปแล้วหรือยัง (นับเฉพาะการแจ้งฝ่ายเดียวกับที่ค้างตอนนี้)
export function lastHandoffFor(row) {
  const h = row?.b?.lastHandoff
  return h && h.dept === row.dept ? h : null
}

// (v1.0.1708) ขั้นปัจจุบันของใบจอง 1 ใบ โดยใช้บริบทของทั้งร้าน (ขั้นที่ร้านใช้จริง) — ให้ LAMI ตอบ "ใบนี้ค้างที่ฝ่ายไหน"
// คืน null ถ้าใบนี้ไม่มีงานค้าง (ถอน/ส่งมอบครบแล้ว)
export function stagesInContext(b, bookings = [], today) {
  const live = (bookings || []).filter(x => x && !x.deleted && !isCancelled(x))
  return bookingStages(b, today, {
    prepSteps: usedSteps(live, PREP_STEPS), afterSteps: usedSteps(live, AFTER_STEPS),
    useBrand: live.some(x => yes(x.dmsBooked) || x.dealerPortalId),
  })
}
export function currentStageFor(b, bookings = [], today) {
  if (!b || b.deleted || isCancelled(b)) return null
  const stages = stagesInContext(b, bookings, today)
  const cur = stages.find(s => !s.done)
  return cur ? { ...cur, deptLabel: DEPTS[cur.dept].label } : null
}

// (v1.0.1711) LINE เช้าของเซลส์: ใบจองของตัวเองที่ "รอฝ่ายอื่น" (ไม่ใช่งานของเซลส์เอง) — รู้ว่าต้องตามใคร
// แสดงเฉพาะที่เลยกำหนด หรือค้างขั้นนี้ 3 วันขึ้นไป (ไม่ให้ข้อความยาวเกิน)
export function sellerWaitingLines(bookings = [], today, isMine = () => true, { max = 4 } = {}) {
  const rows = commandRows(bookings, { today, isMine }).filter(r => r.dept !== 'sales' && (r.current.late || (r.stuck || 0) >= 3))
  if (!rows.length) return []
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  return [`🛰️ ใบจองของคุณที่รอฝ่ายอื่น ${rows.length} ใบ (ช่วยตาม):`,
    ...rows.slice(0, max).map(r => `${r.current.late ? '⚠️' : '•'} ${r.b.bookingNo || '-'} ${first(r.b.custName)} → ${DEPTS[r.dept].label}: ${r.current.label}${r.stuck ? ` (ค้าง ${r.stuck} วัน)` : ''}`),
    ...(rows.length > max ? [`…และอีก ${rows.length - max} ใบ`] : [])]
}

// (v1.0.1713) แถวสำหรับส่งออก Excel (หัวคอลัมน์ภาษาไทย) — มีเบอร์ไม่ได้ เพราะไฟล์อาจถูกส่งต่อ
export function commandExportRows(rows = []) {
  return rows.map(r => ({
    'เลขใบจอง': r.b.bookingNo || '',
    'ลูกค้า': r.b.custName || '',
    'รุ่น': r.b.model || '',
    'เซลส์': r.b.salesName || '',
    'สถานะใบจอง': r.b.status || '',
    'ค้างที่ฝ่าย': DEPTS[r.dept]?.label || r.dept,
    'ขั้นงาน': r.current.label,
    'รายละเอียด': r.current.note || '',
    'เลยกำหนด': r.current.late ? 'ใช่' : '',
    'ค้างขั้นนี้ (วัน)': r.stuck ?? '',
    'จองมา (วัน)': r.age ?? '',
    'กำหนดส่งมอบ': String(r.b.deliveryDate || '').slice(0, 10),
    'แจ้งฝ่ายล่าสุด': r.b.lastHandoff?.dept === r.dept ? String(r.b.lastHandoff.at || '').slice(0, 16).replace('T', ' ') : '',
  }))
}

// (v1.0.1715) งานที่แจ้งฝ่ายแล้วแต่ยังไม่มีใครกด "รับเรื่อง" — hours = แจ้งไปนานเกินกี่ชั่วโมงถึงนับ
export function pendingHandoffs(rows = [], { now = Date.now(), hours = 0 } = {}) {
  return rows.filter(r => {
    const h = lastHandoffFor(r)
    if (!h || h.ackAt) return false
    const t = Date.parse(h.at || '')
    return !hours || (!isNaN(t) && now - t >= hours * 3600000)
  })
}
export function pendingHandoffLine(bookings = [], today, { now = Date.now(), hours = 12 } = {}) {
  const p = pendingHandoffs(commandRows(bookings, { today }), { now, hours })
  if (!p.length) return ''
  const by = {}
  p.forEach(r => { by[r.dept] = (by[r.dept] || 0) + 1 })
  return `📣 แจ้งฝ่ายแล้วยังไม่มีคนรับเรื่อง (เกิน ${hours} ชม.) ${p.length} ใบ: ` + Object.entries(by).map(([k, n]) => `${DEPTS[k].label} ${n}`).join(' · ')
}

// (v1.0.1719) LINE 09:00 ของ "คนในฝ่าย" — ฝ่ายการเงินได้คิวงานการเงิน ผู้จัดการได้คิวสต็อก (ตรงกับ handoffTarget)
// คืน [] ถ้าตำแหน่งนี้ไม่มีฝ่ายประจำ หรือฝ่ายไม่มีงานค้าง · ใช้ชื่อต้นลูกค้าเท่านั้น ไม่มีเบอร์
export const ROLE_DEPTS = { finance: ['finance'], manager: ['stock'] }
export function deptMorningLines(bookings = [], today, role, { appUrl = '', max = 8, names = [] } = {}) {
  const depts = deptsFor(role, names)
  if (!depts.length) return []
  const rows = commandRows(bookings, { today })
  const out = []
  for (const dept of depts) {
    const mine = rows.filter(r => r.dept === dept)
    if (!mine.length) continue
    // เลยกำหนดก่อน แล้วค้างนานสุด
    const sorted = [...mine].sort((a, b) => (!!b.b.ccUrgent - !!a.b.ccUrgent) || (b.current.late - a.current.late) || ((b.stuck || 0) - (a.stuck || 0)))
    const text = deptBriefText(sorted, dept, { today, max }).split('\n')
    text[0] = text[0].replace('งานค้างฝ่าย', '☀️ งานค้างฝ่าย')
    out.push(...text)
    // (v1.0.1755) ใบที่ถูกแจ้งฝ่ายแล้วยังไม่มีใครกดรับ → บอกวิธีรับใน LINE
    const pend = pendingHandoffs(mine).map(r => r.b.bookingNo).filter(Boolean)
    if (pend.length) out.push(`⏳ แจ้งมาแล้วยังไม่มีคนรับ ${pend.length} ใบ: ${pend.slice(0, 6).join(', ')}${pend.length > 6 ? '…' : ''} — พิมพ์ "รับ ${pend[0]}"`)
  }
  if (out.length && appUrl) out.push('👉 ' + String(appUrl).split(',')[0].trim().replace(/\/$/, '') + '/crm/command')
  return out
}

// (v1.0.1720) ⏱️ แต่ละช่วงงานใช้เวลากี่วัน — จากใบจองที่ส่งมอบแล้วในช่วง days วันล่าสุด (ใช้ช่องวันที่ในใบจองเดิม)
// ช่วง: จอง→ส่งเคส (ขาย) · ส่งเคส→ไฟแนนซ์ผ่าน (การเงิน) · ผ่าน→ตัดตัวเลข (รอรถ/ผูกรถ) · ตัดตัวเลข→ส่งมอบ (เตรียมส่งมอบ) · รวม จอง→ส่งมอบ
// นับเฉพาะคู่วันที่ที่กรอกครบและไม่ย้อนกลับ (0–365 วัน) · คืน median/avg/n ต่อช่วง และช่วงที่ช้าสุด
export const PHASES = [
  { key: 'submit', label: 'จอง → ส่งเคสไฟแนนซ์', dept: 'sales', from: ['bookingDate'], to: 'submitDate' },
  { key: 'approve', label: 'ส่งเคส → ไฟแนนซ์ผ่าน', dept: 'finance', from: ['submitDate'], to: 'approveDate' },
  { key: 'cut', label: 'ไฟแนนซ์ผ่าน → ตัดตัวเลข (ได้รถ)', dept: 'stock', from: ['approveDate'], to: 'cutDate' },
  { key: 'deliver', label: 'ตัดตัวเลข → ส่งมอบ', dept: 'prep', from: ['cutDate', 'approveDate'], to: 'actualDeliveryDate' },
]
const median = xs => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2) }
export function stageDurations(bookings = [], today, { days = 90 } = {}) {
  const done = (bookings || []).filter(b => {
    if (!b || b.deleted || isCancelled(b) || !isDelivered(b)) return false
    const d = between(ymd(b.actualDeliveryDate) || ymd(b.deliveryDate), today)
    return d != null && d >= 0 && d <= days
  })
  const span = (b, from, to) => { for (const f of from) { const x = between(ymd(b[f]), ymd(to === 'actualDeliveryDate' ? (b.actualDeliveryDate || b.deliveryDate) : b[to])); if (x != null) return x >= 0 && x <= 365 ? x : null } return null }
  const stat = xs => ({ n: xs.length, median: median(xs), avg: xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length * 10) / 10 : null, max: xs.length ? Math.max(...xs) : null })
  const phases = PHASES.map(p => {
    const xs = done.map(b => span(b, p.from, p.to)).filter(x => x != null)
    return { ...p, ...stat(xs) }
  })
  const totals = done.map(b => span(b, ['bookingDate'], 'actualDeliveryDate')).filter(x => x != null)
  const usable = phases.filter(p => p.n >= 2)
  const slowest = usable.length ? usable.reduce((a, b) => (b.median > a.median ? b : a)) : null
  return { days, delivered: done.length, phases, total: stat(totals), slowest }
}
// ข้อความ 1–2 บรรทัด (LAMI/AI/LINE) — '' ถ้าข้อมูลไม่พอ
export function stageDurationText(bookings = [], today, opts = {}) {
  const r = stageDurations(bookings, today, opts)
  const ps = r.phases.filter(p => p.n)
  if (!ps.length && !r.total.n) return ''
  const parts = ps.map(p => `${p.label} ~${p.median} วัน (${p.n} คัน)`)
  return `⏱️ ${r.days} วันล่าสุด ส่งมอบ ${r.delivered} คัน${r.total.n ? ` · จองถึงส่งมอบ ~${r.total.median} วัน` : ''}${parts.length ? '\n' + parts.join(' · ') : ''}${r.slowest ? `\n🐢 ช้าสุด: ${r.slowest.label} (ฝ่าย${DEPTS[r.slowest.dept].label})` : ''}`
}

// (v1.0.1721) ภาพถ่ายงานค้างรายฝ่ายทุกวัน (worker เก็บลง delivery_forecast_log ตอน 18:00 เป็น cc_<ฝ่าย>, cc_late)
export function commandSnapshot(bookings = [], today) {
  const rows = commandRows(bookings, { today })
  const c = deptCounts(rows)
  const out = { cc_total: rows.length, cc_late: rows.filter(r => r.current.late).length }
  for (const k of Object.keys(DEPTS)) out['cc_' + k] = c[k].n
  return out
}
// ภาพที่เก็บไว้ก่อนวันนี้ — ใช้ภาพ 7 วันก่อน (ถ้ามี) ไม่งั้นภาพล่าสุด · null ถ้ายังไม่เคยเก็บ
export function prevDeptCounts(logs = [], today = '') {
  const ok = (logs || []).filter(l => l && /^\d{4}-\d{2}-\d{2}$/.test(String(l.date || '')) && l.date < today && Number.isFinite(Number(l.cc_total)))
    .sort((a, b) => b.date.localeCompare(a.date))
  if (!ok.length) return null
  const wkDay = dayNum(today) - 7
  const l = ok.find(x => dayNum(x.date) <= wkDay) || ok[0]
  const counts = { total: Number(l.cc_total) || 0, late: Number(l.cc_late) || 0 }
  for (const k of Object.keys(DEPTS)) counts[k] = Number(l['cc_' + k]) || 0
  return { date: l.date, weekAgo: dayNum(l.date) <= wkDay, counts }
}
// (v1.0.1750) แนวโน้มงานค้างรายฝ่าย จากภาพ 18:00 ที่เก็บทุกวัน — { total: [{date, n}], <dept>: [...] } เก่า → ใหม่ · ภาพน้อยกว่า 3 วัน = null
export function deptTrendSeries(logs = [], today = '', { days = 14 } = {}) {
  const ok = (logs || []).filter(l => l && /^\d{4}-\d{2}-\d{2}$/.test(String(l.date || '')) && (!today || l.date <= today) && Number.isFinite(Number(l.cc_total)))
  const byDate = new Map(ok.map(l => [l.date, l]))
  const list = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-days)
  if (list.length < 3) return null
  const out = { total: list.map(l => ({ date: l.date, n: Number(l.cc_total) || 0 })) }
  for (const k of Object.keys(DEPTS)) out[k] = list.map(l => ({ date: l.date, n: Number(l['cc_' + k]) || 0 }))
  return out
}
// ▲2 / ▼1 / = (เทียบกับภาพก่อนหน้า) · '' ถ้าไม่มีภาพเทียบ
export const trendMark = (now, before) => before == null ? '' : now === before ? '=' : (now > before ? '▲' : '▼') + Math.abs(now - before)

// (v1.0.1722) 📜 ประวัติประสานงานของใบจอง (handoffLog) — แจ้งฝ่าย/รับเรื่อง ทุกครั้ง เก็บล่าสุด max รายการ
// entry = { t: 'send'|'ack', dept, at (ISO), by, note }
export function appendHandoffLog(log, entry, max = 20) {
  const list = Array.isArray(log) ? log.filter(x => x && x.at) : []
  return [...list, entry].slice(-max)
}
const whenTh = iso => { const t = Date.parse(iso || ''); if (isNaN(t)) return ''; return `${dmy(iso)} ${new Date(t + 7 * 3600000).toISOString().slice(11, 16)}` }
// แถวสำหรับแสดง (ใหม่สุดก่อน) — รวม lastHandoff เดิมที่เกิดก่อนมีประวัติ (ไม่ให้หาย)
export function handoffHistory(b = {}) {
  let log = Array.isArray(b.handoffLog) ? b.handoffLog.filter(x => x && x.at) : []
  const h = b.lastHandoff
  if (h?.at && !log.some(x => x.t === 'send' && x.at === h.at)) {
    log = [...log, { t: 'send', dept: h.dept, at: h.at, by: h.by || '', note: h.note || '' }]
    if (h.ackAt && !log.some(x => x.t === 'ack' && x.at === h.ackAt)) log.push({ t: 'ack', dept: h.dept, at: h.ackAt, by: h.ackBy || '', note: h.ackNote || '' })
  }
  return log.sort((a, b2) => String(b2.at).localeCompare(String(a.at))).map(x => {
    const d = DEPTS[x.dept] || { icon: '📣', label: x.dept || '' }
    return { ...x, when: whenTh(x.at), text: x.t === 'msg' ? `💬 ${x.by || 'ทีมงาน'}: ${x.note || ''}` : x.t === 'ack' ? `✋ ฝ่าย${d.label}รับเรื่อง${x.by ? ' (' + x.by + ')' : ''}${x.note ? ': 💬 ' + x.note : ''}` : `📣 แจ้งฝ่าย${d.label}${x.by ? ' โดย ' + x.by : ''}${x.note ? ': ' + x.note : ''}` }
  })
}

// (v1.0.1729) 📣 แจ้งทั้งฝ่ายในครั้งเดียว — ข้อความรวมรายการใบจองที่ค้างฝ่ายนี้ (ชื่อต้นลูกค้า ไม่มีเบอร์)
export function bulkHandoffMessage(rows = [], dept, note = '', { max = 15 } = {}) {
  const d = DEPTS[dept] || { icon: '📣', label: dept }
  const mine = rows.filter(r => r.dept === dept)
  const late = mine.filter(r => r.current.late).length
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  const lines = mine.slice(0, max).map(r => `${r.current.late ? '⚠️' : '•'} ${r.b.bookingNo || '-'} ${first(r.b.custName)} → ${r.current.label}${r.stuck ? ` (ค้าง ${r.stuck} วัน)` : ''}`)
  return {
    title: `${d.icon} งานถึงฝ่าย${d.label} ${mine.length} ใบ${late ? ` · ⚠️ เลยกำหนด ${late}` : ''}`,
    body: [...lines, ...(mine.length > max ? [`…และอีก ${mine.length - max} ใบ`] : []), ...(note ? ['📝 ' + note] : [])].join('\n'),
    link: '/crm/command?dept=' + dept,
    count: mine.length,
  }
}

// (v1.0.1730) ฝ่ายไหนรับเรื่องเร็ว/ช้า — จับคู่ "แจ้ง" กับ "รับเรื่อง" ครั้งถัดไปของฝ่ายเดียวกันในใบเดียวกัน (handoffLog + lastHandoff เดิม)
// days = ดูย้อนหลังกี่วัน · คืน { [dept]: { sent, acked, pending, medianHours } }
export function ackSpeedByDept(bookings = [], { now = Date.now(), days = 30 } = {}) {
  const since = now - days * DAY
  const out = {}
  for (const b of bookings || []) {
    if (!b || b.deleted) continue
    const hist = handoffHistory(b).slice().reverse() // เก่า → ใหม่
    for (let i = 0; i < hist.length; i++) {
      const x = hist[i]
      if (x.t !== 'send') continue
      const t0 = Date.parse(x.at)
      if (isNaN(t0) || t0 < since) continue
      const o = out[x.dept] || (out[x.dept] = { sent: 0, acked: 0, pending: 0, hours: [] })
      o.sent++
      const ack = hist.slice(i + 1).find(y => y.dept === x.dept && (y.t === 'ack' || y.t === 'send'))
      const t1 = ack && ack.t === 'ack' ? Date.parse(ack.at) : NaN
      if (!isNaN(t1) && t1 >= t0) { o.acked++; o.hours.push((t1 - t0) / 3600000) } else if (!ack) o.pending++
    }
  }
  for (const o of Object.values(out)) { o.medianHours = o.hours.length ? (h => { const m = h.length >> 1; return Math.round((h.length % 2 ? h[m] : (h[m - 1] + h[m]) / 2) * 10) / 10 })([...o.hours].sort((a, b) => a - b)) : null; delete o.hours }
  return out
}
export function ackSpeedText(bookings = [], opts = {}) {
  const s = ackSpeedByDept(bookings, opts)
  const parts = Object.entries(s).filter(([k]) => DEPTS[k]).sort((a, b) => (b[1].medianHours ?? -1) - (a[1].medianHours ?? -1))
    .map(([k, v]) => `${DEPTS[k].label} แจ้ง ${v.sent} ครั้ง รับแล้ว ${v.acked}${v.medianHours != null ? ` (ใช้เวลา ~${v.medianHours} ชม.)` : ''}${v.pending ? ` · ยังไม่รับ ${v.pending}` : ''}`)
  return parts.length ? `✋ การรับเรื่องแจ้งฝ่าย ${opts.days || 30} วันล่าสุด: ${parts.join(' · ')}` : ''
}

// (v1.0.1731) 🔁 ส่งต่อฝ่ายถัดไปอัตโนมัติ — เทียบขั้นปัจจุบันของแต่ละใบกับที่จดไว้ (b.ccStage = 'ฝ่าย:ขั้น')
// ใบที่ขยับเข้าฝ่ายใหม่ → moved (ระบบแจ้งฝ่ายนั้น) · ใบที่ยังไม่เคยจด → init (จดเงียบๆ ไม่แจ้ง) · งานจบ → 'done'
export function stageTransitions(bookings = [], today) {
  const rows = commandRows(bookings, { today })
  const byId = new Map(rows.map(r => [r.b.id, r]))
  const moved = [], init = [], cleared = []
  for (const b of bookings || []) {
    if (!b || !b.id || b.deleted) continue
    const r = byId.get(b.id)
    const key = r ? `${r.dept}:${r.current.key}` : 'done'
    const prev = String(b.ccStage || '')
    if (prev === key) continue
    if (!prev) { if (r) init.push({ b, key }); continue }
    if (!r) { cleared.push({ b, key }); continue }
    // ขยับภายในฝ่ายเดียวกัน (เช่น ขาย:ข้อมูลครบ → ขาย:ส่งมอบ) แจ้งเฉพาะเมื่อขั้นเปลี่ยนจริง
    moved.push({ b, key, row: r, prevDept: prev.split(':')[0] })
  }
  return { moved, init, cleared }
}
// ข้อความ "📥 งานเข้าฝ่าย…" 1 ข้อความต่อฝ่าย
export function autoHandoffMessages(moved = [], { max = 12 } = {}) {
  const by = {}
  for (const m of moved) (by[m.row.dept] || (by[m.row.dept] = [])).push(m.row)
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  return Object.entries(by).map(([dept, rows]) => {
    const d = DEPTS[dept]
    return {
      dept, rows,
      title: `📥 งานเข้าฝ่าย${d.label} ${rows.length} ใบ`,
      body: [...rows.slice(0, max).map(r => `• ${r.b.bookingNo || '-'} ${first(r.b.custName)}${r.b.model ? ' · ' + r.b.model : ''} → ${r.current.label}${r.current.note ? ' (' + r.current.note + ')' : ''}`), ...(rows.length > max ? [`…และอีก ${rows.length - max} ใบ`] : []), '(ระบบส่งต่ออัตโนมัติเมื่อขั้นก่อนหน้าเสร็จ)'].join('\n'),
      link: '/crm/command?dept=' + dept,
    }
  })
}
// (v1.0.1789) 📈 บอกเซลส์เจ้าของใบเมื่อฝ่ายหลังบ้านทำขั้นของตัวเองเสร็จ แล้วงานไปต่อที่ฝ่ายอื่น (เซลส์บอกลูกค้าได้ทันที)
// ข้ามใบที่งานกลับมาที่ฝ่ายขาย (เซลส์ได้ข้อความ "งานเข้าฝ่ายขาย" อยู่แล้ว) และใบที่ขยับจากฝ่ายขายเอง
export function sellerProgressMessages(moved = [], { max = 10 } = {}) {
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  const by = {}
  for (const m of moved || []) {
    if (!m?.row || m.row.dept === 'sales' || !m.prevDept || m.prevDept === 'sales' || m.prevDept === 'done' || m.prevDept === m.row.dept) continue
    const n = String(m.b?.salesName || '').trim()
    if (n) (by[n] || (by[n] = [])).push(m)
  }
  return Object.entries(by).map(([seller, list]) => ({
    seller,
    title: `📈 ลูกค้าของคุณขยับขั้น ${list.length} ใบ`,
    body: [...list.slice(0, max).map(m => `• ${m.b.bookingNo || '-'} ${first(m.b.custName)}: ${DEPTS[m.prevDept]?.label || m.prevDept} เสร็จแล้ว → ตอนนี้ ${m.row.current.label} (ฝ่าย${DEPTS[m.row.dept]?.label || m.row.dept})`), ...(list.length > max ? [`…และอีก ${list.length - max} ใบ`] : [])].join('\n'),
    link: '/crm/bookings?id=' + encodeURIComponent(list[0].b.id || ''),
  }))
}
// ช่วงเวลาที่ส่งได้ (เวลาไทย) — กลางคืนไม่ส่ง งานที่ขยับตอนกลางคืนจะถูกแจ้งรอบแรกหลัง 08:00
export const autoHandoffHour = (d = new Date()) => { const h = new Date(d.getTime() + 7 * 3600000).getUTCHours(); return h >= 8 && h < 20 }

// (v1.0.1732) คำถาม LAMI เรื่องศูนย์บัญชาการ → ตอบทันทีจากข้อมูลจริง (ไม่ต้องรอ AI)
//   "ฝ่ายไหนรับเรื่องช้า" → ccspeed · "จองถึงส่งมอบกี่วัน" / "แต่ละขั้นใช้เวลากี่วัน" → ccdur
//   "งานค้างฝ่ายการเงิน" / "ฝ่ายทะเบียนค้างอะไร" / "ค้างที่ฝ่ายไหน" → ccdept (dept '' = ทุกฝ่าย)
export function commandSpec(q) {
  const s = String(q || '').replace(/\s+/g, '')
  if (!s) return null
  // (v1.0.1749) "งานฝ่ายฉัน" / "คิวฝ่าย" → คิวงานของฝ่ายที่ฉันดูแล (ตามตำแหน่ง/ชื่อผู้รับผิดชอบที่ตั้งไว้)
  if (/^(?:งาน(?:ค้าง)?)?(?:ใน)?ฝ่าย(?:ฉัน|ของฉัน|เรา|ผม|หนู)|^คิว(?:งาน)?ฝ่าย(?:ฉัน|ของฉัน|เรา)?(?:มีอะไร|บ้าง|กี่ใบ|$)/.test(s)) return { kind: 'ccdept', dept: '', mine: true }
  // (v1.0.1744) "ประชุมเช้า" / "สรุปประชุม" → สรุปเดียวสำหรับประชุมทีม
  if (/^(?:สรุป)?ประชุม(?:เช้า|ทีม)?(?:วันนี้|พรุ่งนี้)?(?:หน่อย)?$|^ประชุม(?:เช้า|ทีม)(?:วันนี้|พรุ่งนี้)?(?:มี|จะ)?(?:คุย)?(?:เรื่อง)?อะไร(?:บ้าง)?$|^สรุป(?:ตอน)?เช้า(?:นี้|วันนี้)?$|^สรุป(?:สำหรับ)?ประชุม/.test(s)) return { kind: 'cchuddle' }
  // (v1.0.3125) "ภาพรวมร้านวันนี้" / "วันนี้ร้านเป็นไง" / "ปัญหาที่ต้องรู้วันนี้" → สรุปเดียวกับประชุมเช้า
  if (/^(?:ช่วย|ขอ)*(?:ภาพรวม|สรุป)(?:ให้)?(?:ของ)?(?:ร้าน|โชว์รูม|สาขา)(?:วันนี้)?(?:ให้)?(?:หน่อย)?$|^(?:วันนี้)?(?:ร้าน|โชว์รูม|สาขา)(?:วันนี้)?เป็น(?:ไง|ยังไง|อย่างไร)(?:บ้าง)?$|^สรุป(?:ให้)?(?:เจ้าของ|ผู้บริหาร|บอส)(?:หน่อย)?$|^(?:ปัญหา|เรื่อง)(?:อะไร)?(?:ที่)?(?:ต้อง|ควร)รู้(?:วันนี้)?(?:บ้าง)?$/.test(s)) return { kind: 'cchuddle' }
  // (v1.0.1737) "คันไหนส่งมอบไม่ทัน" / "ส่งมอบไม่พร้อม" / "นัดส่งมอบเสี่ยง"
  if (/ส่งมอบ(?:จะ)?(?:ไม่ทัน|ไม่พร้อม|ไม่ได้ตามนัด)|ไม่พร้อม(?:ส่ง)?มอบ|เสี่ยง.{0,8}ส่งมอบ|ส่งมอบ.{0,10}เสี่ยง|ทันส่งมอบ(?:ไหม|มั้ย|หรือเปล่า)/.test(s)) return { kind: 'ccrisk' }
  // (v1.0.1761) "วันนี้ประสานงานไปกี่เรื่อง" / "วันนี้แจ้งฝ่ายกี่เรื่อง" → สรุปการประสานงานวันนี้
  if (/(?:วันนี้)?(?:ประสานงาน|แจ้งฝ่าย)(?:ไป)?(?:กี่เรื่อง|กี่ครั้ง|อะไรบ้าง)|สรุป(?:การ)?ประสานงาน|(?:วันนี้)?ใครยังไม่รับเรื่อง/.test(s)) return { kind: 'ccday' }
  // (v1.0.1779) "มีงานด่วนไหม" / "งานด่วนมีอะไรบ้าง" → ใบจอง 🔥 ที่ยังค้าง · "เรื่องที่ฉันแจ้งไปรับยัง" → เรื่องที่ฉันแจ้งฝ่าย 7 วัน
  if (!/BK|\d{3,}/i.test(s) && /^ด่วน(?:มี)?(?:ไหม|มั้ย|อะไร|บ้าง)|(?:งาน|เรื่อง|ใบ(?:จอง)?)ด่วน|(?:มี)?อะไรด่วน|ด่วน(?:มี)?อะไร(?:บ้าง)?|ใบไหนด่วน|คันไหนด่วน/.test(s)) return { kind: 'ccurgent' }
  if (/เรื่องที่(?:ฉัน|ผม|หนู|เรา|กู)?แจ้ง(?:ฝ่าย)?(?:ไป)?|ที่(?:ฉัน|ผม|หนู|เรา)แจ้ง(?:ฝ่าย)?(?:ไป)?(?:แล้ว)?.{0,10}(?:รับ|ยัง|ถึงไหน)|(?:ฉัน|ผม|หนู)แจ้งฝ่าย(?:อะไร|ไป)|แจ้งฝ่าย(?:ไป)?แล้ว.{0,8}(?:รับ|ยัง)|^(?:เรื่อง)?ที่(?:ฉัน|ผม|หนู|เรา)แจ้ง(?:ฝ่าย)?(?:ไป)?(?:แล้ว)?$/.test(s)) return { kind: 'ccmine' }
  if (/(?:ฝ่าย|แผนก)ไหน(?:ทำงาน)?(?:ช้า|ไว|เร็ว)(?:สุด|ที่สุด)?|(?:ฝ่าย|แผนก)ไหน.{0,8}รับเรื่อง|รับเรื่อง.{0,8}(?:ช้า|เร็ว|กี่ชั่วโมง|กี่ชม|นานไหม|ไวไหม)|ความเร็ว.{0,6}รับเรื่อง/.test(s)) return { kind: 'ccspeed' }
  if (/(?:ใบ)?จอง(?:ถึง|จน(?:ถึง)?|ไป(?:ถึง)?)ส่งมอบ.{0,12}(?:กี่วัน|นาน|เฉลี่ย|ใช้เวลา)|(?:แต่ละ)(?:ขั้น(?:ตอน)?|ช่วง(?:งาน)?|ฝ่าย).{0,6}(?:ใช้เวลา|กี่วัน)|ขั้น(?:ตอน)?ไหนใช้เวลา(?:นาน|มาก)|ระยะเวลา(?:แต่ละ)(?:ขั้น|ช่วง|ฝ่าย)/.test(s)) return { kind: 'ccdur' }
  if (/ซ่อม|ศูนย์บริการ|ลีด|ทีม(?:AI|เอไอ)/i.test(s)) return null
  if (/^(?:งาน)?ค้าง(?:อยู่)?(?:ที่)?ฝ่ายไหน|ฝ่ายไหน(?:มี)?(?:งาน)?ค้าง|งานค้าง(?:ราย|แต่ละ)ฝ่าย|ศูนย์บัญชาการ(?:มี|ค้าง)/.test(s)) return { kind: 'ccdept', dept: '' }
  const m = s.match(/(?:งาน)?ค้าง(?:ที่)?ฝ่าย(.{2,14}?)(?:มี|อะไร|บ้าง|กี่|ไหม|มั้ย|ครับ|ค่ะ|คะ|$)|ฝ่าย(.{2,14}?)(?:มี)?(?:งาน)?ค้าง/)
  if (m) { const d = deptFromText(m[1] || m[2]); if (d) return { kind: 'ccdept', dept: d } }
  return null
}

// (v1.0.1733) ⏰ เตือนซ้ำ 1 ครั้ง เมื่อแจ้งฝ่ายแล้วยังไม่มีใครกด ✋ รับเรื่อง เกิน hours ชั่วโมง (settings/command_sla.ackRemindHours, 0 = ปิด)
// เตือนเฉพาะการแจ้งด้วยมือ (ไม่เตือนงานที่ระบบส่งต่ออัตโนมัติ) และใบที่งานยังค้างอยู่ที่ฝ่ายนั้นจริง (rows จาก commandRows) · แจ้งเก่ากว่า maxAgeHours ไม่เตือน (กันเตือนงานเก่าค้างทีเดียวเยอะ)
export const ACK_REMIND_DEFAULT = 4
export function ackRemindHours(cfg = {}) {
  const v = cfg?.ackRemindHours
  if (v === '' || v == null) return ACK_REMIND_DEFAULT
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= 72 ? n : ACK_REMIND_DEFAULT
}
export function ackReminderRows(rows = [], { now = Date.now(), hours = ACK_REMIND_DEFAULT, maxAgeHours = 72 } = {}) {
  if (!(hours > 0)) return []
  const out = []
  for (const r of rows || []) {
    const h = r?.b?.lastHandoff
    if (!h || !h.at || h.ackAt || h.remindAt || h.auto || h.dept !== r.dept) continue
    const t = Date.parse(h.at)
    if (isNaN(t)) continue
    const ago = (now - t) / 3600000
    if (ago >= hours && ago <= maxAgeHours) out.push({ row: r, h, hoursAgo: Math.floor(ago) })
  }
  return out
}
export function ackReminderMessages(list = [], { max = 12 } = {}) {
  const by = {}
  for (const x of list) (by[x.row.dept] || (by[x.row.dept] = [])).push(x)
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  return Object.entries(by).map(([dept, xs]) => {
    const d = DEPTS[dept] || { label: dept }
    const one = xs[0].row.b.bookingNo || ''
    return {
      dept, list: xs,
      title: `⏰ ยังไม่มีคนรับเรื่อง: ฝ่าย${d.label} ${xs.length} ใบ`,
      body: [...xs.slice(0, max).map(x => `• ${x.row.b.bookingNo || '-'} ${first(x.row.b.custName)} → ${x.row.current.label} · แจ้งไป ${x.hoursAgo} ชม.${x.h.by ? ' โดย ' + x.h.by : ''}`),
        ...(xs.length > max ? [`…และอีก ${xs.length - max} ใบ`] : []),
        one ? `✋ เห็นแล้วกด "รับเรื่อง" ในแอป หรือพิมพ์ "รับ ${one}" ใน LINE` : ''].filter(Boolean).join('\n'),
      link: '/crm/command?dept=' + dept,
    }
  })
}

// (v1.0.1735) 📣 เรื่องที่ฉันแจ้งฝ่าย (7 วันล่าสุด) — ให้คนแจ้งเห็นว่าฝ่ายรับเรื่องหรือยัง และตอบกลับว่าอะไร
// ของฉัน = lastHandoff.byUid ตรง uid หรือ by ตรงชื่อ · ยังไม่รับมาก่อน แล้วเรียงใหม่ → เก่า
export function mySentHandoffs(bookings = [], { uid = '', names = [], now = Date.now(), days = 7 } = {}) {
  const nm = new Set((names || []).map(n => String(n || '').trim()).filter(Boolean))
  const out = []
  for (const b of bookings || []) {
    const h = b?.lastHandoff
    if (!b || b.deleted || !h?.at || h.auto) continue
    if (!((uid && h.byUid === uid) || (!h.byUid && nm.has(String(h.by || '').trim())))) continue
    const t = Date.parse(h.at)
    if (isNaN(t) || now - t > days * 86400000) continue
    out.push({ b, h, acked: !!h.ackAt, hoursAgo: Math.max(0, Math.floor((now - t) / 3600000)) })
  }
  return out.sort((x, y) => (x.acked - y.acked) || String(y.h.at).localeCompare(String(x.h.at)))
}

// (v1.0.1736) 🚨 นัดส่งมอบภายใน days วัน (รวมวันนี้) แต่ขั้นก่อนส่งมอบยังไม่ครบ — ต้องเร่งก่อนถึงวันนัด
export function deliveryRisks(rows = [], today, { days = 3 } = {}) {
  const out = []
  for (const r of rows || []) {
    const b = r?.b
    if (!b || isDelivered(b) || !ymd(b.deliveryDate)) continue
    const d = between(today, b.deliveryDate)
    if (d == null || d < 0 || d > days) continue
    const missing = (r.stages || []).filter(s => !s.done && s.key !== 'deliver' && s.key !== 'after')
    if (missing.length) out.push({ row: r, b, inDays: d, missing })
  }
  return out.sort((x, y) => x.inDays - y.inDays || String(x.b.bookingNo || '').localeCompare(String(y.b.bookingNo || '')))
}
export function deliveryRiskText(list = [], { max = 8 } = {}) {
  if (!list.length) return ''
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  const when = x => x.inDays === 0 ? 'วันนี้' : x.inDays === 1 ? 'พรุ่งนี้' : dmy(x.b.deliveryDate).slice(0, 5)
  return [`🚨 นัดส่งมอบใกล้ถึงแต่ยังไม่พร้อม ${list.length} คัน`,
    ...list.slice(0, max).map(x => `• ${x.b.bookingNo || '-'} ${first(x.b.custName)} ส่งมอบ${when(x)} — ขาด: ${x.missing.map(s => s.label + (s.key === 'prep' && s.note ? ' (' + s.note.replace(/^ขาด:\s*/, '') + ')' : '')).join(', ')}`),
    ...(list.length > max ? [`…และอีก ${list.length - max} คัน`] : [])].join('\n')
}

// (v1.0.1738) 🗓️ สรุปประชุมเช้า — ข้อความเดียววางกลุ่ม LINE ทีม/อ่านตอนประชุม (ชื่อต้นลูกค้าเท่านั้น ไม่มีเบอร์)
// ยอดเมื่อวาน/เดือนนี้ · นัดส่งมอบวันนี้-พรุ่งนี้ · ส่งมอบไม่ทัน · งานค้างรายฝ่าย · แจ้งฝ่ายแล้วยังไม่มีคนรับ
export function morningHuddleText(bookings = [], today, { now = Date.now(), max = 6 } = {}) {
  const live = (bookings || []).filter(b => b && !b.deleted)
  const ym = String(today).slice(0, 7)
  const yest = (() => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10) })()
  const tmr = (() => { const d = new Date(today + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10) })()
  const bd = b => ymd(b.bookingDate) || ymd(b.createdAt)
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  const bookYest = live.filter(b => bd(b) === yest).length
  const bookMonth = live.filter(b => bd(b).startsWith(ym) && !isCancelled(b)).length
  const dlvMonth = live.filter(b => deliveredMonth(b) === ym).length
  const due = d => live.filter(b => !isCancelled(b) && !isDelivered(b) && ymd(b.deliveryDate) === d)
  const dToday = due(today), dTmr = due(tmr)
  const rows = commandRows(live, { today })
  const risks = deliveryRisks(rows, today)
  const c = deptCounts(rows)
  const pend = pendingHandoffs(rows, { now, hours: 4 })
  const line = (b) => `${b.bookingNo || '-'} ${first(b.custName)} · ${b.model || '-'}${b.salesName ? ' · ' + b.salesName : ''}`
  const out = [`🗓️ ประชุมเช้า ${dmy(today)}`,
    `📊 จองเมื่อวาน ${bookYest} · จองเดือนนี้ ${bookMonth} · ส่งมอบเดือนนี้ ${dlvMonth} คัน`]
  out.push(`🚗 นัดส่งมอบวันนี้ ${dToday.length} · พรุ่งนี้ ${dTmr.length}`)
  for (const b of [...dToday, ...dTmr].slice(0, max)) out.push(`  • ${ymd(b.deliveryDate) === today ? 'วันนี้' : 'พรุ่งนี้'} ${line(b)}`)
  const rt = deliveryRiskText(risks, { max })
  if (rt) out.push(rt)
  const parts = Object.entries(c).filter(([, v]) => v.n).sort((a, b) => b[1].n - a[1].n).map(([k, v]) => `${DEPTS[k].label} ${v.n}${v.late ? ` (⚠️${v.late})` : ''}`)
  if (parts.length) out.push(`🛰️ งานค้างรายฝ่าย ${rows.length} ใบ: ${parts.join(' · ')}`)
  // (v1.0.1777) งานด่วนที่ยังค้าง
  const urg = rows.filter(r => r.b.ccUrgent)
  if (urg.length) out.push(`🔥 งานด่วน ${urg.length} ใบ: ${urg.slice(0, max).map(r => `${r.b.bookingNo || '-'} ${first(r.b.custName)} → ${DEPTS[r.dept]?.label || r.dept}`).join(', ')}`)
  if (pend.length) out.push(`⏳ แจ้งฝ่ายแล้วยังไม่มีคนรับ ${pend.length} ใบ: ${pend.slice(0, max).map(r => `${r.b.bookingNo || '-'} (${DEPTS[r.dept]?.label || r.dept})`).join(', ')}`)
  return out.join('\n')
}

// (v1.0.1751) 💬 ข้อความในใบจอง — คุยงานต่อกันได้ในใบเดียว (เซลส์ ↔ ฝ่ายที่รับงาน) · เก็บใน handoffLog เป็น t:'msg'
// ผู้รับ = ฝ่ายที่งานค้างอยู่/ที่แจ้งล่าสุด + เซลส์เจ้าของใบ + คนที่แจ้งล่าสุด (ระบบไม่ส่งกลับหาคนพิมพ์เอง)
export function bookingMessage(b = {}, note = '', by = '', dept = '') {
  const first = String(b.custName || 'ลูกค้า').trim().split(/\s+/)[0]
  const d = dept || b.lastHandoff?.dept || ''
  const t = d ? handoffTarget(d, b) : { roles: [], names: b.salesName ? [String(b.salesName).trim()] : [] }
  return {
    title: `💬 ${b.bookingNo || ''} ${first}: ข้อความจาก${by ? ' ' + by : 'ทีมงาน'}`.replace(/\s+/g, ' ').trim(),
    body: String(note || '').trim().slice(0, 300),
    link: '/crm/bookings?id=' + encodeURIComponent(b.id || ''),
    roles: t.roles || [], names: [...new Set([...(t.names || []), ...(b.salesName ? [String(b.salesName).trim()] : [])])],
    uids: b.lastHandoff?.byUid ? [b.lastHandoff.byUid] : [],
  }
}

// (v1.0.1779) 🔥 งานด่วนที่ยังค้าง — ใบละบรรทัด: ค้างฝ่ายไหน · แจ้งแล้ว/รับแล้วหรือยัง · เหตุผลที่ตั้งด่วน
export function ccUrgentText(rows = [], { max = 10, now = Date.now() } = {}) {
  const urg = (rows || []).filter(r => r?.b?.ccUrgent)
  if (!urg.length) return ''
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  const ago = iso => { const t = Date.parse(iso || ''); if (isNaN(t)) return ''; const h = Math.max(0, Math.floor((now - t) / 3600000)); return h < 24 ? h + ' ชม.' : Math.floor(h / 24) + ' วัน' }
  const lines = urg.slice(0, max).map(r => {
    const b = r.b, h = b.lastHandoff
    const st = h?.at && h.dept === r.dept ? (h.ackAt ? `✋ ${h.ackBy || 'รับแล้ว'}` : `⏳ ยังไม่มีคนรับ (${ago(h.at)})`) : '📣 ยังไม่ได้แจ้งฝ่าย'
    const why = typeof b.ccUrgent === 'object' && b.ccUrgent?.note ? ` · "${String(b.ccUrgent.note).slice(0, 40)}"` : ''
    return `🔥 ${b.bookingNo || '-'} ${first(b.custName)} · ${b.model || '-'} → ${DEPTS[r.dept]?.label || r.dept} · ${st}${why}`
  })
  return [`🔥 งานด่วนที่ยังค้าง ${urg.length} ใบ`, ...lines, ...(urg.length > max ? [`… อีก ${urg.length - max} ใบ`] : [])].join('\n')
}

// (v1.0.1779) 📣 เรื่องที่ฉันแจ้งฝ่าย 7 วัน — ยังไม่มีคนรับขึ้นก่อน แล้วตามด้วยที่รับแล้ว (พร้อมข้อความตอบกลับ)
export function mySentText(bookings = [], { uid = '', names = [], now = Date.now(), max = 10 } = {}) {
  const list = mySentHandoffs(bookings, { uid, names, now })
  if (!list.length) return ''
  const ago = h => h < 24 ? h + ' ชม.' : Math.floor(h / 24) + ' วัน'
  const pend = list.filter(x => !x.acked).length
  const lines = list.slice(0, max).map(x => {
    const d = DEPTS[x.h.dept]?.label || x.h.dept || '-'
    return x.acked
      ? `✋ ${x.b.bookingNo || '-'} → ${d} · ${x.h.ackBy || 'รับแล้ว'}${x.h.ackNote ? ` "${String(x.h.ackNote).slice(0, 40)}"` : ''}`
      : `⏳ ${x.b.bookingNo || '-'} → ${d} · ยังไม่มีคนรับ (${ago(x.hoursAgo)})`
  })
  return [`📣 เรื่องที่คุณแจ้งฝ่าย 7 วัน: ${list.length} เรื่อง · ยังไม่มีคนรับ ${pend}`, ...lines, ...(list.length > max ? ['…'] : [])].join('\n')
}

// (v1.0.1757) 🛰️ สรุปการประสานงานวันนี้ (รายงาน 18:00) — นับจาก handoffLog ที่เกิดวันนี้ (เวลาไทย)
// คืน '' ถ้าวันนี้ไม่มีการแจ้ง/รับ/ข้อความเลย
export function ccDayText(bookings = [], today = '') {
  const dayOf = iso => { const t = Date.parse(iso || ''); return isNaN(t) ? '' : new Date(t + 7 * 3600000).toISOString().slice(0, 10) }
  let sent = 0, acked = 0, msgs = 0, auto = 0
  const waiting = []
  for (const b of bookings || []) {
    if (!b || b.deleted) continue
    for (const x of handoffHistory(b)) {
      if (dayOf(x.at) !== today) continue
      if (x.t === 'send') { sent++; if (x.auto || x.by === 'ระบบ') auto++ } else if (x.t === 'ack') acked++; else if (x.t === 'msg') msgs++
    }
    const h = b.lastHandoff
    if (h?.at && !h.ackAt && !h.auto && dayOf(h.at) === today) waiting.push(b.bookingNo || '-')
  }
  if (!sent && !acked && !msgs) return ''
  return `🛰️ ประสานงานวันนี้: แจ้งฝ่าย ${sent} เรื่อง${auto ? ` (อัตโนมัติ ${auto})` : ''} · รับเรื่องแล้ว ${acked}${msgs ? ` · 💬 ข้อความ ${msgs}` : ''}${waiting.length ? `\n  ⏳ ยังไม่มีคนรับ ${waiting.length} ใบ: ${waiting.slice(0, 6).join(', ')}${waiting.length > 6 ? ' …' : ''}` : ''}`
}

// (v1.0.1758) 📖 คู่มือย่อสำหรับทีม — ส่งเข้ากลุ่ม LINE ได้ (ไม่มีข้อมูลลูกค้า)
export function ccGuideText(appUrl = '') {
  const u = String(appUrl || '').replace(/\/$/, '')
  return [
    '📖 วิธีใช้ศูนย์ประสานงาน LAMOM One',
    '',
    '🛰️ หน้า ศูนย์บัญชาการ' + (u ? ` (${u}/crm/command)` : '') + ' — ดูว่าใบจองแต่ละใบค้างที่ฝ่ายไหน เลยกำหนดหรือยัง',
    '📣 แจ้งฝ่าย — กดในใบจอง หรือพิมพ์ใน LINE: แจ้งฝ่าย BK1234 ข้อความ (ระบบแจ้งฝ่ายที่งานค้างอยู่ ในแอป + LINE)',
    '✋ รับเรื่อง — กดในแอป (กระดิ่ง/ใบจอง) หรือพิมพ์ใน LINE: รับ BK1234',
    '💬 รับ + ตอบกลับ — พิมพ์ใน LINE: รับ BK1234 เอกสารครบแล้ว',
    '💬 ส่งข้อความในใบจอง — พิมพ์ใน LINE: ตอบ BK1234 ข้อความ',
    '🔥 งานด่วน — พิมพ์ใน LINE: ด่วน BK1234 เหตุผล · ยกเลิก: ยกเลิกด่วน BK1234',
    '⏰ ถ้าแจ้งแล้วไม่มีคนรับ ระบบเตือนซ้ำให้อัตโนมัติ',
    '',
    '👆 ใต้ข้อความ LINE มีปุ่มคำสั่งลัด — เจ้าของแตะ ✅ อนุมัติ / ❌ ไม่อนุมัติ ได้เลยไม่ต้องพิมพ์รหัส',
    '📱 ถามใน LINE ได้เลย:',
    '• ประชุมเช้า — สรุปเดียวสำหรับประชุมทีม',
    '• งานฝ่ายฉัน — คิวงานของฝ่ายเรา',
    '• คันไหนส่งมอบไม่ทัน',
    '• ฝ่ายไหนรับเรื่องช้า',
    '• มีงานด่วนไหม · เรื่องที่ฉันแจ้งไปรับยัง',
    '• ส่วนลดที่ขอไปอนุมัติยัง · คำขอของฉัน · เหลือวันลากี่วัน',
    '• ยกเลิกคำขอ <รหัส> — ถอนคำขอของตัวเองที่ยังรออนุมัติ',
    '',
    '📝 ยื่นคำขอทาง LINE ได้เลย (หัวหน้าได้แจ้งพร้อมรหัสอนุมัติ):',
    '• ขอลาป่วย วันนี้ ไม่สบาย · ขอลาพักร้อน 20/12 ถึง 22/12',
    '• ขอ OT วันนี้ 2 ชม. เคลียร์งาน',
    '• ขอเบิกค่าน้ำมัน 500 ไปส่งรถลูกค้า',
    '• ขอส่วนลด สมชาย S07 30000',
    '',
    '🧲 เซลส์ลงงานจาก LINE ได้เลย:',
    '• ลีดใหม่ สมชาย 0812345678 S07 — เพิ่มลูกค้า + นัดติดตาม 3 ครั้ง',
    '• นัดทดลองขับ สมชาย พรุ่งนี้ 14:00 · นัดโชว์รูม สมชาย พรุ่งนี้ 14:00',
    '• เลื่อนนัด สมชาย มะรืน 15:00 · ยกเลิกนัด สมชาย',
    '• ผลทดลองขับ สมชาย สนใจมาก (อาจจะ · ไม่สนใจ · จองแล้ว · ไม่มา) · ลองขับค้างผล',
    '• ออกใบเสนอ สมชาย S07 ลด 20000 ดาวน์ 20% 72 งวด',
    '• ใบเสนอ สมชาย ตกลง / ไม่เอา ราคาสูง / ส่งแล้ว / ต่ออายุ',
    '• ทดลองขับแล้วยังไม่ออกใบเสนอ — ใครสนใจแต่ยังไม่ได้ใบเสนอราคา',
    '• มาแล้ว สมชาย · ไม่มา สมชาย — นัดโชว์รูมวันนี้',
    '• จด สมชาย ชอบสีขาว รอโบนัส — จดโน้ตลงไทม์ไลน์ลูกค้า',
    '• นัด สมชาย พรุ่งนี้ — นัดโทรติดตาม · โทรแล้ว สมชาย · เสียดีล สมชาย เหตุผล',
    '• ราคา S07 · ผ่อน S07 ดาวน์ 20% 60 งวด',
    '',
    '👑 หัวหน้า/เจ้าของ:',
    '• OT เดือนนี้ / ใครทำ OT เยอะสุด — ชั่วโมงและค่า OT รายคน (เตือนคนเกิน 36 ชม.)',
    '• รออนุมัติ — ทุกเรื่องที่ค้าง (ส่วนลด ลา OT เบิกเงิน ค่าใช้จ่าย คืนเงิน เงินสดย่อย) แล้วตอบ อนุมัติ รหัส ได้เลย · ในแอปกด ✅ อนุมัติที่นี่ ในศูนย์บัญชาการ',
    '• ประกาศ ข้อความ — 📢 ถึงทุกคน · ประกาศ ฝ่ายการเงิน ข้อความ — ถึงฝ่ายเดียว',
  ].join('\n')
}

// (v1.0.1767) LINE 09:00 ส่วนตัว: เรื่องที่ฉันแจ้งฝ่ายแล้วยังไม่มีคนรับ (7 วัน) — ให้คนแจ้งตามต่อได้
export function mySentPendingLine(bookings = [], { uid = '', names = [], now = Date.now(), max = 5 } = {}) {
  const list = mySentHandoffs(bookings, { uid, names, now }).filter(x => !x.acked)
  if (!list.length) return ''
  const items = list.slice(0, max).map(x => `${x.b.bookingNo || '-'} (${DEPTS[x.h.dept]?.label || x.h.dept || '-'} · ${x.hoursAgo < 24 ? x.hoursAgo + ' ชม.' : Math.floor(x.hoursAgo / 24) + ' วัน'})`)
  return `📣 เรื่องที่คุณแจ้งฝ่ายแล้วยังไม่มีคนรับ ${list.length} เรื่อง: ${items.join(', ')}${list.length > max ? ' …' : ''}`
}

// (v1.0.1768) ข้อความสำเร็จรูปตอนกด 📣 แจ้งฝ่าย — แตะเดียวไม่ต้องพิมพ์ (แก้ต่อได้)
export const HANDOFF_QUICK_NOTES = {
  sales: ['ช่วยติดต่อลูกค้าให้หน่อย', 'ลูกค้าขาดเอกสาร ช่วยตามให้', 'ช่วยนัดวันรับรถกับลูกค้า'],
  admin: ['ช่วยคีย์ใบจองในระบบแบรนด์', 'ข้อมูลในใบจองเปลี่ยน ช่วยแก้ในระบบ'],
  finance: ['ลูกค้าส่งเอกสารครบแล้ว ช่วยยื่นไฟแนนซ์', 'ขอผลไฟแนนซ์ด่วน', 'ลูกค้าขอเปลี่ยนไฟแนนซ์'],
  stock: ['ไฟแนนซ์ผ่านแล้ว ช่วยหารถ/ผูกรถ', 'ลูกค้าถามวันรถเข้า', 'ลูกค้าขอเปลี่ยนสี'],
  prep: ['ลูกค้านัดรับรถแล้ว ช่วยเตรียมรถ', 'ขอติดฟิล์ม/อุปกรณ์ตามใบจอง', 'ขอล้างรถก่อนส่งมอบ'],
  registration: ['เอกสารทะเบียนครบแล้ว', 'ลูกค้าถามป้ายทะเบียน'],
}

// (v1.0.1769) ข้อความตอบกลับสำเร็จรูปตอน 💬 รับ + ตอบกลับ
export const ACK_QUICK_NOTES = ['รับทราบ กำลังดำเนินการ', 'ขอเอกสารเพิ่ม', 'ดำเนินการเสร็จแล้ว', 'รอผลอีก 1–2 วัน', 'โทรคุยกันหน่อย']
export const MSG_QUICK_NOTES = ['ลูกค้าโอนเงินแล้ว', 'เอกสารครบแล้ว', 'ลูกค้าขอเลื่อนวันรับรถ', 'ลูกค้าถามความคืบหน้า']

// (v1.0.1778) จำนวนการแจ้งฝ่าย/รับเรื่องต่อวัน (เวลาไทย) ย้อนหลัง days วัน — ดูว่าทีมใช้ระบบประสานงานจริงแค่ไหน
export function ccDailySeries(bookings = [], today = '', { days = 14 } = {}) {
  const dayOf = iso => { const t = Date.parse(iso || ''); return isNaN(t) ? '' : new Date(t + 7 * 3600000).toISOString().slice(0, 10) }
  const list = []
  const base = new Date(today + 'T00:00:00Z')
  for (let i = days - 1; i >= 0; i--) { const d = new Date(base); d.setUTCDate(d.getUTCDate() - i); list.push({ date: d.toISOString().slice(0, 10), sent: 0, acked: 0 }) }
  const idx = new Map(list.map((x, i) => [x.date, i]))
  for (const b of bookings || []) {
    if (!b || b.deleted) continue
    for (const x of handoffHistory(b)) {
      const i = idx.get(dayOf(x.at)); if (i == null) continue
      if (x.t === 'send') list[i].sent++; else if (x.t === 'ack') list[i].acked++
    }
  }
  return list
}

// (v1.0.1807) 📅 ตารางวันนี้ทั้งร้าน — ส่งมอบ · ทดลองขับ · นัดโชว์รูม · นัดเข้าศูนย์ เรียงตามเวลา (ศูนย์บัญชาการ)
export const AGENDA_KINDS = {
  dlv: { icon: '🚗', label: 'ส่งมอบ', path: '/crm/bookings' },
  td: { icon: '🚙', label: 'ทดลองขับ', path: '/crm/testdrive' },
  show: { icon: '🏬', label: 'นัดโชว์รูม', path: '/crm/showroom' },
  svc: { icon: '🔧', label: 'เข้าศูนย์', path: '/service/appointment' },
}
export function todayAgenda({ bookings = [], testDrives = [], appointments = [], serviceAppts = [] } = {}, today = '') {
  const off = s => /cancel|ยกเลิก|no.?show/i.test(String(s || ''))
  const first = n => String(n || 'ลูกค้า').trim().split(/\s+/)[0]
  const tm = t => { const m = String(t || '').match(/(\d{1,2})[:.](\d{2})/); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : '' }
  const items = []
  for (const b of bookings || []) if (b && !b.deleted && !isCancelled(b) && !isDelivered(b) && ymd(b.deliveryDate) === today)
    items.push({ kind: 'dlv', time: tm(b.deliveryTime), id: b.id, text: `${b.bookingNo || ''} ${first(b.custName)} · ${b.model || '-'}`.trim(), who: b.salesName || '' })
  for (const t of testDrives || []) if (t && !t.deleted && !off(t.status) && ymd(t.date) === today)
    items.push({ kind: 'td', time: tm(t.time), text: `${first(t.customerName)} · ${t.model || '-'}`, who: t.staff || '' })
  for (const a of appointments || []) if (a && !a.deleted && !off(a.status) && ymd(a.date) === today)
    items.push({ kind: 'show', time: tm(a.time), text: `${first(a.custName)}${a.interestedIn ? ' · ' + a.interestedIn : ''}`, who: a.salesperson || '' })
  for (const s of serviceAppts || []) if (s && !s.deleted && !off(s.status) && ymd(s.date) === today)
    items.push({ kind: 'svc', time: tm(s.time), text: `${first(s.custName)} · ${s.model || s.plate || '-'}${s.type ? ' · ' + s.type : ''}`, who: s.tech || '' })
  items.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'))
  const counts = Object.keys(AGENDA_KINDS).map(k => ({ kind: k, ...AGENDA_KINDS[k], n: items.filter(x => x.kind === k).length }))
  return { items, counts }
}

// (v1.0.1812) ข้อความตารางทั้งร้าน (LINE "ตารางวันนี้" / "ตารางพรุ่งนี้")
export function agendaText(ag, { label = 'วันนี้', max = 20 } = {}) {
  if (!ag || !ag.items.length) return `📅 ${label}ทั้งร้านยังไม่มีนัด (ส่งมอบ/ทดลองขับ/โชว์รูม/เข้าศูนย์)`
  const head = `📅 ${label}ทั้งร้าน ${ag.items.length} นัด: ${ag.counts.filter(c => c.n).map(c => `${c.icon} ${c.label} ${c.n}`).join(' · ')}`
  return [head, ...ag.items.slice(0, max).map(x => `${x.time || '--:--'} ${AGENDA_KINDS[x.kind].icon} ${x.text}${x.who ? ' · ' + x.who : ''}`), ...(ag.items.length > max ? [`… อีก ${ag.items.length - max} นัด`] : [])].join('\n')
}
