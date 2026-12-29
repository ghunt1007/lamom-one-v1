// (v1.0.3052) สรุปคนและค่าจ้างทั้งปี (หน้า 🎆 สรุปทั้งปี) — ฟังก์ชันล้วน
import { normPayroll } from './payrollRecord.js'
const n = v => Number(v) || 0
const ymd = v => String(v || '').slice(0, 10)
const full = s => `${s?.firstName || ''} ${s?.lastName || ''}`.trim() || String(s?.name || '').trim()

export function hrYearSummary({ staff = [], offboarding = [], payroll = [], overtime = [], leaves = [], year }) {
  const y = String(year), start = `${y}-01-01`, end = `${y}-12-31`
  const live = (staff || []).filter(s => s && !s.deleted)
  const lefts = (offboarding || []).filter(o => o && !o.deleted && ymd(o.lastDay).startsWith(y + '-'))
  const leftNames = new Set(lefts.map(o => String(o.name || o.staffName || '').trim()).filter(Boolean))
  const leftBefore = s => (offboarding || []).some(o => o && !o.deleted && ymd(o.lastDay) && ymd(o.lastDay) <= end && [full(s), s.nickname].includes(String(o.name || o.staffName || '').trim()))
  const joined = live.filter(s => ymd(s.startDate).startsWith(y + '-'))
  const headcount = live.filter(s => (!s.startDate || ymd(s.startDate) <= end) && !leftBefore(s) && s.status !== 'inactive').length
  const pay = (payroll || []).filter(r => r && !r.deleted && String(r.month || '').startsWith(y + '-') && r.status === 'paid').map(normPayroll)
  const wages = pay.reduce((a, r) => a + r.base + r.commission + r.bonus + r.ot - r.deductions, 0)
  const sso = pay.reduce((a, r) => a + r.sso, 0)
  const ewf = pay.reduce((a, r) => a + r.ewf, 0)
  const tax = pay.reduce((a, r) => a + r.tax, 0)
  const months = new Set(pay.map(r => r.month)).size
  const ots = (overtime || []).filter(o => o && !o.deleted && ymd(o.date).startsWith(y + '-') && ['approved', 'paid'].includes(o.status))
  const otHours = ots.reduce((a, o) => a + n(o.hours), 0)
  const lv = {}
  for (const l of leaves || []) {
    if (!l || l.deleted || l.status !== 'approved') continue
    if (ymd(l.from) > end || (ymd(l.to) || ymd(l.from)) < start) continue
    lv[l.type || 'other'] = (lv[l.type || 'other'] || 0) + n(l.days)
  }
  return { headcount, joined: joined.length, left: lefts.length, leftNames: [...leftNames], wages, ssoEmployer: sso, ewfEmployer: ewf, tax, months, otHours, leave: lv, cost: wages + sso + ewf }
}
