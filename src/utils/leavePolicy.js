// (v1.0.2997) สิทธิ์ลาตามกฎหมายแรงงาน + นับวันลาที่ใช้/คงเหลือ + วันหยุดแยกตามฝ่าย — ฟังก์ชันล้วน มีเทสใน leavePolicy.test.js
// อ้างอิง พ.ร.บ.คุ้มครองแรงงาน พ.ศ. 2541 แก้ไขล่าสุดฉบับที่ 9 พ.ศ. 2568 (มีผล 7 ธ.ค. 2568):
//  • ลาป่วย: ลาได้เท่าที่ป่วยจริง ได้ค่าจ้างปีละไม่เกิน 30 วันทำงาน (ม.32, 57)
//  • ลากิจธุระอันจำเป็น: ปีละไม่น้อยกว่า 3 วันทำงาน ได้ค่าจ้าง (ม.34, 57/1)
//  • ลาพักร้อน (วันหยุดพักผ่อนประจำปี): ทำงานครบ 1 ปี ได้ปีละไม่น้อยกว่า 6 วันทำงาน (ม.30)
//  • ลาคลอด: 120 วันต่อครรภ์ นายจ้างจ่ายไม่เกิน 60 วัน (ฉบับที่ 9)
//  • ลาช่วยภรรยาคลอด: 15 วันทำงาน ใช้ภายใน 90 วันหลังคลอด ได้ค่าจ้าง (ฉบับที่ 9)
//  • ลารับราชการทหาร (ฝึก/ตรวจสอบพล): ได้ค่าจ้างปีละไม่เกิน 60 วัน (ม.35, 58)
//  • ลาบวช: กฎหมายไม่บังคับ — เป็นสวัสดิการบริษัท (ตั้งค่าเองได้)
// บริษัทให้มากกว่ากฎหมายได้ (เจ้าของแก้ใน ⚙ ตั้งสิทธิ์ลา) แต่ห้ามน้อยกว่า — normalizePolicy บังคับขั้นต่ำให้

import { leaveDaysInYear } from './leaveNotice.js'
export { leaveDaysInYear }

export const LEAVE_TYPES = {
  sick:      { label: '🤒 ลาป่วย', short: 'ลาป่วย', badge: 'warning' },
  personal:  { label: '📋 ลากิจ', short: 'ลากิจ', badge: 'primary' },
  annual:    { label: '🏖 ลาพักร้อน', short: 'ลาพักร้อน', badge: 'success' },
  maternity: { label: '👶 ลาคลอด', short: 'ลาคลอด', badge: 'accent' },
  paternity: { label: '👨‍🍼 ลาช่วยภรรยาคลอด', short: 'ลาช่วยภรรยาคลอด', badge: 'accent' },
  military:  { label: '🎖 ลารับราชการทหาร', short: 'ลารับราชการทหาร', badge: 'secondary' },
  ordain:    { label: '🧡 ลาบวช', short: 'ลาบวช', badge: 'warning' },
  unpaid:    { label: '💔 ลาไม่รับค่าจ้าง', short: 'ลาไม่รับค่าจ้าง', badge: 'danger' },
}

// ขั้นต่ำตามกฎหมาย (วัน/ปี; ลาคลอด = ต่อครรภ์)
export const LAW_MIN = { sick: 30, personal: 3, annual: 6, maternity: 120, paternity: 15, military: 60 }
export const DEFAULT_POLICY = { ...LAW_MIN, ordain: 15 }
export const LAW_NOTE = 'ตาม พ.ร.บ.คุ้มครองแรงงาน (แก้ไขฉบับที่ 9 พ.ศ. 2568): ลาป่วยได้ค่าจ้าง 30 วัน · ลากิจ 3 วัน · ลาพักร้อน 6 วัน (ทำงานครบ 1 ปี) · ลาคลอด 120 วัน · ลาช่วยภรรยาคลอด 15 วัน'
// 3 ประเภทหลักที่โชว์ยอดใช้/เหลือทุกคน
export const MAIN_TYPES = ['sick', 'annual', 'personal']

export function normalizePolicy(p = {}) {
  const out = { ...DEFAULT_POLICY }
  Object.keys(DEFAULT_POLICY).forEach(k => {
    const v = Math.round(Number(p?.[k]))
    if (Number.isFinite(v) && v >= 0 && v <= 365) out[k] = Math.max(v, LAW_MIN[k] || 0)
  })
  // (v1.0.3004) ยกวันพักร้อนที่เหลือไปปีถัดไปได้สูงสุดกี่วัน (ม.30 ตกลงสะสมได้) · 0 = ไม่ยก
  const c = Math.round(Number(p?.annualCarryMax))
  out.annualCarryMax = Number.isFinite(c) && c > 0 ? Math.min(c, 60) : 0
  return out
}

// (v1.0.3004) วันพักร้อนที่ยกมาจากปีก่อน = ที่เหลือปีก่อน (ไม่รวมที่ยกมาซ้อน) แต่ไม่เกิน annualCarryMax
export function annualCarry({ leaves = [], names = [], year, policy = DEFAULT_POLICY, startDate = '' } = {}) {
  const pol = normalizePolicy(policy)
  if (!pol.annualCarryMax || !year) return 0
  const keys = new Set((names || []).map(n => String(n || '').replace(/\s+/g, '').toLowerCase()).filter(Boolean))
  if (!keys.size) return 0
  const prev = Number(year) - 1
  const ent = annualEntitlement(startDate, prev, pol).days
  const used = (leaves || []).filter(l => l && !l.deleted && l.type === 'annual' && l.status === 'approved' && keys.has(String(l.staff || '').replace(/\s+/g, '').toLowerCase()))
    .reduce((a, l) => a + leaveDaysInYear(l, prev), 0)
  return Math.min(pol.annualCarryMax, Math.max(0, ent - used))
}

const isYmd = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))
const addDays = (ymd, n) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10) }

// ── วันหยุดแยกตามฝ่าย ──
// holiday.departments = รายชื่อฝ่ายที่หยุด · ว่าง/ไม่มี = ทุกฝ่ายหยุด
export function holidayDepts(h) { return Array.isArray(h?.departments) ? h.departments.filter(Boolean) : [] }
export function holidayAppliesTo(h, dept) {
  const ds = holidayDepts(h)
  return !ds.length || !dept || ds.includes(String(dept).trim())
}
export function holidayDeptLabel(h) { const ds = holidayDepts(h); return ds.length ? ds.join(', ') : 'ทุกฝ่าย' }

// (v1.0.3001) วันหยุดประจำสัปดาห์รายคน: staff.weeklyOff = [0..6] (0 = อาทิตย์) — โชว์รูมหยุดไม่ตรงกันทุกคน
export const WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']
export const WEEKDAYS_SHORT = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส']
export function weeklyOffOf(s) { return Array.isArray(s?.weeklyOff) ? [...new Set(s.weeklyOff.map(Number).filter(n => n >= 0 && n <= 6))].sort() : [] }
export function weeklyOffLabel(arr = []) { const a = (arr || []).map(Number).filter(n => n >= 0 && n <= 6); return a.length ? a.map(n => WEEKDAYS_SHORT[n]).join(', ') : '' }
const dowOf = ymd => new Date(Date.UTC(+ymd.slice(0, 4), +ymd.slice(5, 7) - 1, +ymd.slice(8, 10))).getUTCDay()

// ลาครึ่งวัน
export const HALF_LABEL = { am: 'ครึ่งเช้า', pm: 'ครึ่งบ่าย' }
export function daysLabel(l) { const d = Number(l?.days) || 0; return `${d} วัน${l?.half && HALF_LABEL[l.half] ? ` (${HALF_LABEL[l.half]})` : ''}` }

// จำนวนวันลา: นับวันปฏิทิน from..to ไม่นับวันหยุดที่ฝ่ายของพนักงานหยุดอยู่แล้ว และวันหยุดประจำสัปดาห์ของคนนั้น (ลาตรงวันหยุดไม่เสียสิทธิ์)
export function countLeaveDays(from, to, holidays = [], dept = '', weeklyOff = []) {
  if (!isYmd(from)) return { days: 0, skipped: [] }
  const end = isYmd(to) && to >= from ? to : from
  const off = new Map()
  ;(holidays || []).forEach(h => { if (h && !h.deleted && isYmd(String(h.date || '').slice(0, 10)) && holidayAppliesTo(h, dept)) off.set(String(h.date).slice(0, 10), h.name || 'วันหยุด') })
  const wk = new Set((weeklyOff || []).map(Number))
  let days = 0; const skipped = []
  for (let d = from, i = 0; d <= end && i < 400; d = addDays(d, 1), i++) {
    if (off.has(d)) skipped.push({ date: d, name: off.get(d) })
    else if (wk.has(dowOf(d))) skipped.push({ date: d, name: 'วันหยุดประจำสัปดาห์', weekly: true })
    else days++
  }
  return { days, skipped }
}

// ── สิทธิ์ลาพักร้อนตามอายุงาน ──
// ครบ 1 ปีภายในปีนั้น → ได้เต็มสิทธิ์ · ยังไม่ครบ → 0 (บอกวันที่ครบ) · ไม่มีวันเริ่มงาน → ให้เต็มสิทธิ์ไว้ก่อน
export function annualEntitlement(startDate, year, policy = DEFAULT_POLICY) {
  const full = normalizePolicy(policy).annual
  if (!isYmd(startDate)) return { days: full, eligibleOn: '', unknownStart: true }
  const [y, m, d] = startDate.split('-').map(Number)
  const anniv = new Date(Date.UTC(y + 1, m - 1, d)).toISOString().slice(0, 10)
  if (anniv <= `${year}-12-31`) return { days: full, eligibleOn: anniv > `${year}-01-01` ? anniv : '' }
  return { days: 0, eligibleOn: anniv }
}

const nk = s => String(s || '').replace(/\s+/g, '').toLowerCase()
export const staffName = s => `${s?.firstName || ''} ${s?.lastName || ''}`.trim() || String(s?.name || '').trim()

// ยอดลาของพนักงาน 1 คนในปี year: { [type]: { used, pending, total, left, over } }
// used = อนุมัติแล้ว · pending = รออนุมัติ · left = total − used (ไม่ติดลบ) · over = ใช้เกินสิทธิ์กี่วัน (ป่วยเกิน 30 = ไม่ได้ค่าจ้างส่วนเกิน)
export function leaveBalance({ name = '', leaves = [], year, policy = DEFAULT_POLICY, startDate = '' } = {}) {
  const pol = normalizePolicy(policy)
  const key = nk(name)
  const mine = (leaves || []).filter(l => l && !l.deleted && nk(l.staff) === key)
  const ann = annualEntitlement(startDate, year, pol)
  const carry = annualCarry({ leaves, names: [name], year, policy: pol, startDate })
  const out = {}
  Object.keys(LEAVE_TYPES).forEach(t => {
    const sum = st => mine.filter(l => l.type === t && l.status === st).reduce((a, l) => a + leaveDaysInYear(l, year), 0)
    const used = sum('approved'), pending = sum('pending')
    const total = t === 'annual' ? ann.days + carry : t === 'unpaid' ? null : (pol[t] ?? null)
    out[t] = { used, pending, total, left: total == null ? null : Math.max(0, total - used), over: total == null ? 0 : Math.max(0, used - total) }
  })
  out.annual.eligibleOn = carry && !ann.days ? '' : ann.eligibleOn
  out.annual.carry = carry
  out.annual.unknownStart = !!ann.unknownStart
  return out
}

// ข้อความสั้นสำหรับช่องยื่นลา: "ลาป่วย ใช้แล้ว 4 · เหลือ 26 จาก 30 วัน (รออนุมัติ 1)"
export function balanceLine(type, b) {
  const t = LEAVE_TYPES[type]
  if (!t || !b) return ''
  if (b.total == null) return `${t.short} ใช้แล้ว ${b.used} วัน${b.pending ? ` (รออนุมัติ ${b.pending})` : ''}`
  if (type === 'annual' && !b.total && b.eligibleOn) return `${t.short}: ยังไม่ครบ 1 ปี ได้สิทธิ์ตั้งแต่ ${dmyTh(b.eligibleOn)}`
  return `${t.short} ใช้แล้ว ${b.used} · เหลือ ${b.left} จาก ${b.total} วัน${b.pending ? ` (รออนุมัติ ${b.pending})` : ''}`
}
// (v1.0.3047) หลังยื่นลา: บอกสิทธิ์ที่เหลือของประเภทนั้น (นับใบนี้เป็นรออนุมัติแล้ว) + เตือนถ้ารวมแล้วเกินสิทธิ์
export function afterRequestLine(type, b) {
  if (!b || type === 'unpaid') return ''
  const line = balanceLine(type, b)
  if (!line) return ''
  const over = b.total == null ? 0 : Math.max(0, b.used + b.pending - b.total)
  return `📊 ${line}${over ? `\n⚠️ ถ้าอนุมัติทั้งหมดจะเกินสิทธิ์ ${over} วัน — ส่วนที่เกินอาจหักเงินเดือน` : ''}`
}
export const dmyTh = d => (isYmd(d) ? `${d.slice(8)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}` : '-')

// ใบลา → รายการบนปฏิทิน (1 รายการต่อวัน ไม่ลงวันหยุดของฝ่ายนั้น) · เฉพาะอนุมัติแล้ว/รออนุมัติ
export function leaveCalendarDays(l, holidays = [], dept = '', weeklyOff = []) {
  if (!l || l.deleted || !['approved', 'pending'].includes(l.status)) return []
  const from = String(l.from || '').slice(0, 10)
  if (!isYmd(from)) return []
  const to = isYmd(String(l.to || '').slice(0, 10)) && l.to >= from ? String(l.to).slice(0, 10) : from
  const { skipped } = countLeaveDays(from, to, holidays, dept, weeklyOff)
  const skip = new Set(skipped.map(s => s.date))
  const out = []
  for (let d = from, i = 0; d <= to && i < 120; d = addDays(d, 1), i++) if (!skip.has(d)) out.push(d)
  return out
}

// (v1.0.3001) สิทธิ์ 3 ประเภทหลักของคนหนึ่ง (ใช้กับคำตอบ LINE/LAMI "เหลือวันลากี่วัน")
export function leaveTotals(policy = DEFAULT_POLICY, startDate = '', year, { leaves = [], names = [] } = {}) {
  const pol = normalizePolicy(policy), ann = annualEntitlement(startDate, year, pol)
  const carry = annualCarry({ leaves, names, year, policy: pol, startDate })
  return { sick: pol.sick, personal: pol.personal, annual: ann.days + carry, annualEligibleOn: carry && !ann.days ? '' : ann.eligibleOn, annualCarry: carry }
}

// (v1.0.3001) วันหยุดตามประเพณี: กฎหมาย (ม.29) ให้ไม่น้อยกว่าปีละ 13 วัน รวมวันแรงงาน — ถ้าตรงวันหยุดประจำสัปดาห์ต้องให้หยุดชดเชย
// นับวันหยุดนักขัตฤกษ์ + วันหยุดบริษัท (ไม่นับ "กิจกรรมพิเศษ") ที่ฝ่ายนั้นได้หยุด ในปีที่ดู
export const TRADITIONAL_MIN = 13
export function traditionalCount(holidays = [], year, dept = '') {
  const y = String(year)
  const ds = new Set((holidays || []).filter(h => h && !h.deleted && String(h.date || '').startsWith(y + '-') && h.type !== 'special' && holidayAppliesTo(h, dept)).map(h => String(h.date).slice(0, 10)))
  return ds.size
}
export function traditionalByDept(holidays = [], year, depts = []) {
  return (depts || []).map(d => ({ dept: d, n: traditionalCount(holidays, year, d) }))
}

// (v1.0.3077) วันหยุดตามประเพณีที่ตรงกับวันหยุดประจำสัปดาห์ของพนักงาน → ต้องได้หยุดชดเชยวันทำงานถัดไป (ม.29 วรรคสอง)
// คืน [{ date, name, staff: [ชื่อ] }] เฉพาะวันหยุดของปีนั้นที่ฝ่ายของคนนั้นได้หยุด · ไม่นับกิจกรรม (special)
export function compDayList(holidays = [], year, staff = []) {
  const y = String(year), out = []
  const people = (staff || []).filter(s => s && !s.deleted && s.status !== 'inactive').map(s => ({ name: staffName(s), dept: String(s.dept || '').trim(), off: weeklyOffOf(s) })).filter(p => p.name && p.off.length)
  const seen = new Set()
  ;(holidays || []).filter(h => h && !h.deleted && h.type !== 'special' && String(h.date || '').startsWith(y + '-'))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .forEach(h => {
      const d = String(h.date).slice(0, 10)
      if (seen.has(d)) return
      seen.add(d)
      const dow = new Date(d + 'T00:00:00Z').getUTCDay()
      const names = people.filter(p => p.off.includes(dow) && holidayAppliesTo(h, p.dept)).map(p => p.name)
      if (names.length) out.push({ date: d, name: String(h.name || ''), staff: names })
    })
  return out
}
