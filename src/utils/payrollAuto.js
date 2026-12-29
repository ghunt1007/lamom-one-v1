// (v1.0.3002) ดึง OT ที่อนุมัติ และวันลาที่ไม่ได้ค่าจ้าง เข้าหน้าเงินเดือนเอง — ฟังก์ชันล้วน มีเทสใน payrollAuto.test.js
// เดิมหน้า Payroll ตั้ง OT = 0 ทุกคนเสมอ ทั้งที่หน้า OT มีปุ่ม "💸 จ่ายพร้อมเงินเดือน" — ยอด OT ไม่เคยถึงสลิปจริง
// และใบลาไม่รับค่าจ้าง / ลาป่วยเกิน 30 วัน ก็ไม่ถูกหักเลย
//
// กติกาที่ใช้ (บอกไว้ให้แก้ง่าย):
//  • ค่าแรงต่อวัน = เงินเดือน ÷ 30 · ต่อชั่วโมง = ÷ 30 ÷ 8 (ฐานเดียวกับหน้า OT)
//  • OT = ชั่วโมง × ค่าแรงต่อชั่วโมง × 1.5 · ใช้ hourlyRate ที่บันทึกไว้ในใบ OT ก่อน (OT จาก LINE ไม่มี → คิดจากเงินเดือน)
//  • นับเฉพาะ OT ที่ "อนุมัติแล้ว" หรือ "ส่งเข้ารอบเงินเดือนแล้ว" ของเดือนนั้น
//  • หักวันลา: ลาไม่รับค่าจ้างทุกวัน + วันลาที่เกินสิทธิ์ที่ได้ค่าจ้างในปีนั้น (ลาป่วยเกิน 30, ลากิจเกินสิทธิ์ ฯลฯ)
//    ลาคลอด นายจ้างจ่ายไม่เกิน 60 วัน (ส่วนที่เหลือประกันสังคมจ่าย) · นับเฉพาะใบลาที่อนุมัติแล้ว
//  • วันหยุดของฝ่าย และวันหยุดประจำสัปดาห์ของคนนั้นไม่นับเป็นวันลา (เหมือนหน้าใบลา)
import { leaveCalendarDays, normalizePolicy, annualEntitlement, annualCarry, LEAVE_TYPES } from './leavePolicy.js'

export const OT_MULT = 1.5
// (v1.0.3018) ประเภท OT ตาม พ.ร.บ.คุ้มครองแรงงาน (ม.61–63) สำหรับลูกจ้างรายเดือน:
//  ot = ล่วงเวลาวันทำงาน 1.5 เท่า · holiday = ทำงานในวันหยุด (ชั่วโมงปกติ) จ่ายเพิ่มอีก 1 เท่า · holidayot = ล่วงเวลาในวันหยุด 3 เท่า
export const OT_KINDS = { ot: { label: 'ล่วงเวลาวันทำงาน', mult: 1.5 }, holiday: { label: 'ทำงานวันหยุด', mult: 1 }, holidayot: { label: 'ล่วงเวลาวันหยุด', mult: 3 } }
export const otMult = o => (OT_KINDS[o?.otKind] || OT_KINDS.ot).mult
export const EMPLOYER_PAID_MATERNITY = 60
const nk = s => String(s || '').replace(/\s+/g, '').toLowerCase()
const num = v => Number(v) || 0
export const dailyRate = base => num(base) / 30
export const hourlyRate = base => Math.round(num(base) / 30 / 8)

export function otForMonth({ name = '', staffId = '', base = 0, month = '', records = [] } = {}) {
  const key = nk(name)
  const rows = (records || []).filter(o => o && !o.deleted && ['approved', 'paid'].includes(o.status)
    && String(o.date || '').startsWith(month) && ((staffId && o.staffId === staffId) || (key && nk(o.staff) === key)))
  let hours = 0, pay = 0
  rows.forEach(o => {
    const h = num(o.hours)
    const rate = num(o.hourlyRate) || hourlyRate(base)
    hours += h
    pay += h * rate * otMult(o)
  })
  return { hours: Math.round(hours * 10) / 10, pay: Math.round(pay), count: rows.length }
}

// วันลาที่ได้ค่าจ้างต่อปีของแต่ละประเภท
export function paidCaps(policy, startDate, year, carry = 0) {
  const pol = normalizePolicy(policy)
  return {
    sick: pol.sick, personal: pol.personal, annual: annualEntitlement(startDate, year, pol).days + carry,
    maternity: Math.min(EMPLOYER_PAID_MATERNITY, pol.maternity), paternity: pol.paternity, military: pol.military,
    ordain: pol.ordain, unpaid: 0,
  }
}

export function unpaidLeaveForMonth({ name = '', base = 0, month = '', leaves = [], holidays = [], dept = '', weeklyOff = [], policy = {}, startDate = '' } = {}) {
  const year = month.slice(0, 4)
  const caps = paidCaps(policy, startDate, +year, annualCarry({ leaves, names: [name], year: +year, policy, startDate }))
  const key = nk(name)
  const days = []
  ;(leaves || []).filter(l => l && !l.deleted && l.status === 'approved' && nk(l.staff) === key && LEAVE_TYPES[l.type]).forEach(l => {
    const ds = leaveCalendarDays(l, holidays, dept, weeklyOff).filter(d => d.startsWith(year + '-'))
    const w = l.half && ds.length === 1 ? 0.5 : 1
    ds.forEach(d => days.push({ d, type: l.type, w }))
  })
  days.sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : 0))
  const used = {}
  const byType = {}
  let total = 0
  for (const x of days) {
    const cap = caps[x.type] ?? 0
    const before = used[x.type] || 0
    used[x.type] = before + x.w
    const over = Math.max(0, Math.min(x.w, before + x.w - cap))
    if (over > 0 && x.d.startsWith(month)) { total += over; byType[x.type] = (byType[x.type] || 0) + over }
  }
  const lines = Object.entries(byType).map(([t, n]) => `${LEAVE_TYPES[t].short}${t === 'unpaid' ? '' : 'เกินสิทธิ์'} ${n} วัน`)
  return { days: total, deduct: Math.round(total * dailyRate(base)), byType, lines }
}

// ค่าเริ่มต้นของแถวเงินเดือนที่ยังไม่เคยบันทึก (ใส่ให้เอง ยังแก้ได้ใน ✏️)
export function autoPayrollRow({ staff = {}, base = 0, month = '', otRecords = [], leaves = [], holidays = [], policy = {}, loans = [], exits = [], claims = [], bonuses = [] } = {}) {
  const name = `${staff.firstName || ''} ${staff.lastName || ''}`.trim() || String(staff.name || '')
  const ot = otForMonth({ name, staffId: staff.id, base, month, records: otRecords })
  const lv = unpaidLeaveForMonth({ name, base, month, leaves, holidays, dept: staff.dept || '', weeklyOff: staff.weeklyOff || [], policy, startDate: staff.startDate || '' })
  const ln = loansForMonth({ name, month, loans })
  const emp = employmentForMonth({ startDate: staff.startDate || '', lastDay: exitDayOf(staff, exits), month })
  const empDeduct = emp.active && emp.off ? Math.round(num(base) * emp.off / emp.dim) : 0
  const notes = [emp.note, ...lv.lines].filter(Boolean)
  const rb = claimsForMonth({ name, staffId: staff.id, month, claims })
  const bn = bonusForMonth({ staff, month, bonuses })
  return { bonus: bn.total, bonusItems: bn.items, ot: ot.pay, otHours: ot.hours, otCount: ot.count, deductions: lv.deduct + empDeduct, leaveDays: lv.days, leaveNote: notes.join(' · '), loan: ln.deduct, loanItems: ln.items, active: emp.active, empDeduct, reimburse: rb.total, reimburseItems: rb.items }
}

// (v1.0.3030) โบนัสจากหน้า Bonus Pool ที่กด "จ่ายพร้อมเงินเดือน" เดือนนี้ (payrollMonth) → เป็นเงินได้ (รวมในช่องเบี้ยเลี้ยง/คอม)
// จับคู่ด้วย staffId หรือชื่อเต็ม/ชื่อเล่น/ชื่อต้น (Bonus Pool เก็บแค่ชื่อ) · already = จ่ายไปแล้วกับรอบนี้
export function bonusForMonth({ staff = {}, month = '', bonuses = [] } = {}) {
  const keys = new Set([nk(`${staff.firstName || ''}${staff.lastName || ''}`), nk(staff.name), nk(staff.nickname)].filter(Boolean))
  const items = (bonuses || []).filter(b => b && !b.deleted && b.kind !== 'settings' && b.payrollMonth === month && num(b.approvedBonus) > 0
    && ((staff.id && b.staffId === staff.id) || keys.has(nk(b.name))))
    .map(b => ({ id: b.id, amount: Math.round(num(b.approvedBonus) * 100) / 100, already: !!b.paid }))
  return { total: Math.round(items.reduce((a, x) => a + x.amount, 0) * 100) / 100, items }
}

// (v1.0.3019) ใบเบิกค่าใช้จ่ายที่อนุมัติแล้วยังไม่จ่าย → คืนพร้อมเงินเดือน (ไม่ใช่เงินได้ ไม่คิดภาษี/ประกันสังคม)
// รวมใบที่จ่ายผ่านเงินเดือนเดือนนี้ไปแล้ว (payrollMonth = เดือนนี้) ให้ยอดคงเดิมหลังกดจ่าย · ใบที่ลงวันที่หลังสิ้นเดือนยังไม่รวม
export function claimsForMonth({ name = '', staffId = '', month = '', claims = [] } = {}) {
  const key = nk(name)
  const end = month + '-31'
  const items = (claims || []).filter(c => c && !c.deleted && ((staffId && c.staffId === staffId) || (key && nk(c.staffName) === key))
    && ((c.status === 'approved' && String(c.date || '').slice(0, 10) <= end) || (c.status === 'paid' && c.payrollMonth === month)))
    .map(c => ({ id: c.id, amount: Math.round(num(c.amount) * 100) / 100, already: c.status === 'paid' }))
  return { total: Math.round(items.reduce((a, x) => a + x.amount, 0) * 100) / 100, items }
}

// (v1.0.3012) วันสุดท้ายจาก offboarding_staff (ชื่อเต็ม หรือชื่อเล่น) — เดิมคนที่ออกแล้วยังโผล่ในเงินเดือนทุกเดือน
export function exitDayOf(staff = {}, exits = []) {
  const full = nk(`${staff.firstName || ''}${staff.lastName || ''}`) || nk(staff.name)
  const nick = nk(staff.nickname)
  const hit = (exits || []).filter(o => o && !o.deleted && o.lastDay && (nk(o.name) === full || (nick && nk(o.name) === nick)))
    .sort((a, b) => String(b.lastDay).localeCompare(String(a.lastDay)))[0]
  return hit ? String(hit.lastDay).slice(0, 10) : ''
}

// (v1.0.3012) เดือนแรก/เดือนสุดท้ายของการทำงาน: วันก่อนเริ่มงาน/หลังวันสุดท้ายไม่จ่าย (เงินเดือน × วันที่ไม่ได้ทำ ÷ วันในเดือน)
// ยังไม่เริ่มงาน หรือออกไปก่อนเดือนนี้ → active:false (ไม่ต้องอยู่ในรายการเงินเดือน)
export function employmentForMonth({ startDate = '', lastDay = '', month = '' } = {}) {
  const [y, m] = String(month).split('-').map(Number)
  if (!y || !m) return { active: true, off: 0, dim: 30, note: '' }
  const dim = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const first = `${month}-01`, last = `${month}-${String(dim).padStart(2, '0')}`
  const sd = String(startDate || '').slice(0, 10), ld = String(lastDay || '').slice(0, 10)
  if (sd && /^\d{4}-\d{2}-\d{2}$/.test(sd) && sd > last) return { active: false, off: 0, dim, note: '' }
  if (ld && /^\d{4}-\d{2}-\d{2}$/.test(ld) && ld < first) return { active: false, off: 0, dim, note: '' }
  const dm = d => `${d.slice(8, 10)}/${d.slice(5, 7)}`
  let from = 1, to = dim
  const notes = []
  if (sd && sd >= first && sd <= last) from = +sd.slice(8, 10)
  if (ld && ld >= first && ld <= last) to = +ld.slice(8, 10)
  if (from > 1) notes.push(`เริ่มงาน ${dm(sd)}`)
  if (to < dim) notes.push(`วันสุดท้าย ${dm(ld)}`)
  const off = Math.min(dim, (from - 1) + (dim - to))
  return { active: true, off, dim, note: off ? `${notes.join(' · ')} (ไม่นับ ${off} วัน)` : '' }
}

// (v1.0.3003) เงินกู้/เบิกล่วงหน้าพนักงาน (staff_loans) — หน้าเงินกู้บอก "หักจากเงินเดือน" แต่เดิมไม่เคยถึงหน้าเงินเดือน
// งวดละ = ยอดกู้ ÷ จำนวนงวด (งวดสุดท้ายเก็บเศษ) · lastDeductMonth = เดือนที่หักงวดล่าสุดแล้ว (กันหักซ้ำ)
export function loanInstallment(l) {
  const n = Math.max(1, Math.round(num(l?.installments)) || 1), amt = num(l?.amount)
  const per = Math.round(amt / n), done = Math.max(0, Math.round(num(l?.paidInstallments)))
  return done >= n - 1 ? Math.max(0, amt - per * (n - 1)) : per
}
// (v1.0.3387) อนุมัติแล้วยังไม่ได้โอน = ยังไม่เป็นหนี้ ห้ามหักเงินเดือน · ใบก่อนวันนี้ไม่เคยมีปุ่มโอน ถือว่าโอนแล้วตามเดิม
export const LOAN_PAYOUT_FROM = '2026-12-29'
export const loanWaits = l => l?.status === 'approved' && !l.paidOutAt && !num(l.paidInstallments) && String(l.date || '').slice(0, 10) >= LOAN_PAYOUT_FROM
export function loansForMonth({ name = '', month = '', loans = [] } = {}) {
  const key = nk(name)
  const items = []
  ;(loans || []).filter(l => l && !l.deleted && key && nk(l.staff) === key && String(l.date || '').slice(0, 7) <= month).forEach(l => {
    const n = Math.max(1, Math.round(num(l.installments)) || 1), done = Math.round(num(l.paidInstallments))
    const already = l.lastDeductMonth === month
    if (already) items.push({ id: l.id, amount: num(l.lastDeductAmount) || loanInstallment({ ...l, paidInstallments: done - 1 }), no: done, of: n, already: true })
    else if (l.status === 'approved' && done < n && !loanWaits(l) && !(l.paidOutAt && String(l.paidOutAt).slice(0, 7) >= month)) items.push({ id: l.id, amount: loanInstallment(l), no: done + 1, of: n, already: false })
  })
  return { deduct: items.reduce((a, x) => a + x.amount, 0), items }
}
