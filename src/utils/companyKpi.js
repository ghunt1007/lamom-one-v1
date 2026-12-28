// (v1.0.3283) KPI บริษัท: ผลจริงทุกหมวดจากข้อมูลที่ร้านมี · เป้าร้านตั้งเอง (service_settings/kpi) ไม่มีเป้าอ้างอิงที่ระบบคิดให้
import { toDateStr } from './format.js'
import { soldRows } from './salesRows.js'
import { knownGross } from './saleCost.js'
import { isClosedJob, closedDay, serviceRevenue } from './serviceRev.js'
import { avgScore } from './voiceRows.js'
import { debtRows, debtSummary } from './debtRows.js'
import { sumMonths } from './salesBudget.js'

// sum = ยอดสะสม (เป้าที่ตั้งเป็นต่อเดือน) · low = ยิ่งน้อยยิ่งดี · budget = เป้ามาจากหน้าเป้ายอดขาย
export const KPI_GROUPS = [
  { id: 'sales', label: 'ยอดขาย', icon: '💰', color: 'success', path: '/finance/sales-budget', kpis: [
    { key: 'units', name: 'รถที่ขายได้', unit: 'คัน', sum: true, budget: 'units' },
    { key: 'revenue', name: 'ยอดขายรถ', unit: 'บาท', sum: true, budget: 'targets' },
    { key: 'margin', name: 'กำไรขั้นต้น', unit: '%', hint: 'เฉพาะคันที่รู้ต้นทุน' },
    { key: 'convRate', name: 'ใบจองที่ส่งมอบแล้ว', unit: '%', hint: 'จากใบที่จองในช่วงนี้' },
    { key: 'cancelRate', name: 'ถอนจอง', unit: '%', low: true, hint: 'จากใบที่จองในช่วงนี้' },
  ] },
  { id: 'crm', label: 'ลูกค้า', icon: '👥', color: 'primary', path: '/crm/customers', kpis: [
    { key: 'newLeads', name: 'ลูกค้าใหม่', unit: 'คน', sum: true },
    { key: 'leadConv', name: 'ลูกค้าใหม่ที่จองแล้ว', unit: '%' },
    { key: 'score', name: 'คะแนนลูกค้า', unit: 'จาก 5', dec: 1, max: 5 },
  ] },
  { id: 'service', label: 'ศูนย์บริการ', icon: '🔧', color: 'warning', path: '/analytics/service', kpis: [
    { key: 'svcRev', name: 'รายได้งานที่ปิดแล้ว', unit: 'บาท', sum: true },
    { key: 'svcJobs', name: 'งานที่ปิดแล้ว', unit: 'งาน', sum: true },
    { key: 'svcDays', name: 'เวลาซ่อมเฉลี่ย', unit: 'วัน', dec: 1, low: true },
    { key: 'svcScore', name: 'คะแนนงานบริการ', unit: 'จาก 5', dec: 1, max: 5 },
  ] },
  { id: 'marketing', label: 'การตลาด', icon: '📣', color: 'danger', path: '/analytics/funnel', kpis: [
    { key: 'reviews', name: 'รีวิวใหม่', unit: 'รีวิว', sum: true },
    { key: 'srcKnown', name: 'ลูกค้าที่รู้ว่ามาจากไหน', unit: '%' },
  ] },
  { id: 'hr', label: 'ทีมงาน', icon: '👤', color: 'accent', path: '/hr/attendance', kpis: [
    { key: 'onTime', name: 'มาทำงานตรงเวลา', unit: '%', hint: 'จากวันที่ลงเวลา' },
  ] },
  { id: 'finance', label: 'การเงิน', icon: '💳', color: 'accent', path: '/finance/debt', kpis: [
    { key: 'overdue', name: 'หนี้เกินกำหนด (ตอนนี้)', unit: 'บาท', low: true },
  ] },
]
export const ALL_KPIS = KPI_GROUPS.flatMap(g => g.kpis)

const p2 = n => String(n).padStart(2, '0')
const last = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate()
const span = (id, label, y, a, b) => ({ id, label, year: y, m1: a, m2: b, from: `${y}-${p2(a)}-01`, to: `${y}-${p2(b)}-${last(y, b)}` })
export function kpiPeriods(today) {
  const y = +today.slice(0, 4), m = +today.slice(5, 7), [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1]
  return [
    span('month', 'เดือนนี้', y, m, m), span('prev', 'เดือนก่อน', py, pm, pm),
    ...[1, 2, 3, 4].filter(q => (q - 1) * 3 < m).map(q => span('q' + q, `ไตรมาส ${q}/${y + 543}`, y, q * 3 - 2, q * 3)),
    span('year', `ทั้งปี ${y + 543}`, y, 1, 12), span('lastyear', `ทั้งปี ${y + 542}`, y - 1, 1, 12),
  ]
}
/** ผ่านไปแล้วกี่ส่วนของช่วง (นับวันนี้ด้วย) 0–1 */
export function elapsed(p, today) {
  if (today > p.to) return 1
  if (today < p.from) return 0
  const d = s => Date.parse(s + 'T00:00:00Z') / 864e5
  return (d(today) - d(p.from) + 1) / (d(p.to) - d(p.from) + 1)
}

const pct = (a, b) => b ? Math.round(a / b * 1000) / 10 : null
const alive = r => (r || []).filter(x => x && !x.deleted)
const CANCEL = /ถอนจอง|ยกเลิก/

export function kpiActuals({ sales = [], bookings = [], customers = [], jobs = [], voices = [], attendance = [], debts = [] }, p, today) {
  const inP = d => !!d && d >= p.from && d <= p.to
  const sold = soldRows(sales).filter(s => inP(String(s.date || '').slice(0, 10)))
  const booked = alive(bookings).filter(b => inP(String(b.bookingDate || '').slice(0, 10)))
  const deliveredIds = new Set(sales.filter(s => s.delivered).map(s => s.id))
  const fresh = alive(customers).filter(c => inP(toDateStr(c.createdAt)))
  const closed = (jobs || []).filter(j => isClosedJob(j) && inP(closedDay(j)))
  const days = closed.filter(j => j.doneAt).map(j => (Date.parse(j.doneAt) - Date.parse(toDateStr(j.createdAt) + 'T00:00:00+07:00')) / 864e5).filter(d => d >= 0)
  const voice = (voices || []).filter(v => inP(v.date))
  const came = alive(attendance).filter(a => inP(a.date) && ['present', 'late', 'absent'].includes(a.status))
  return {
    units: sold.length, revenue: sold.reduce((a, s) => a + (Number(s.salePrice) || 0), 0), margin: knownGross(sold).pct,
    convRate: pct(booked.filter(b => deliveredIds.has(b.id)).length, booked.length),
    cancelRate: pct(booked.filter(b => CANCEL.test(b.status || '')).length, booked.length),
    newLeads: fresh.length, leadConv: pct(fresh.filter(c => c.bookingId || ['booking', 'delivered'].includes(c.stage)).length, fresh.length),
    score: avgScore(voice), svcScore: avgScore(voice.filter(v => v.department === 'service')),
    svcRev: serviceRevenue(closed), svcJobs: closed.length, svcDays: days.length ? days.reduce((a, d) => a + d, 0) / days.length : null,
    reviews: voice.filter(v => v.type === 'review').length, srcKnown: pct(fresh.filter(c => c.source && !['other', 'unknown', 'อื่นๆ'].includes(c.source)).length, fresh.length),
    onTime: pct(came.filter(a => a.status === 'present').length, came.length),
    overdue: debtSummary(debtRows(debts, today), today).lateSum,
  }
}

/** เป้าของช่วงนี้ → { full, now } · now = ยอดที่ควรได้ถึงวันนี้ (ยอดสะสมเท่านั้น) · ไม่ได้ตั้ง = null */
export function kpiTarget(k, p, { budget, own = {} }, today) {
  const n = p.m2 - p.m1 + 1
  const v = k.budget ? sumMonths(budget?.[k.budget], p.m1, p.m2) : Number(own[k.key]) > 0 ? Number(own[k.key]) * (k.sum ? n : 1) : null
  return v ? { full: v, now: k.sum ? v * elapsed(p, today) : v } : null
}
export function kpiScore(k, actual, t) {
  if (actual == null || !t || !(t.now > 0)) return null
  if (k.low) return actual <= t.now ? 100 : Math.round(t.now / actual * 100)
  return Math.round(actual / t.now * 100)
}
/** เฉลี่ยโดยไม่ให้ข้อที่เกินเป้ามากไปกลบข้อที่ต่ำ */
export const avgOf = scores => { const s = scores.filter(x => x != null).map(x => Math.min(100, x)); return s.length ? Math.round(s.reduce((a, x) => a + x, 0) / s.length) : null }
export const kpiText = (k, v) => v == null ? '—' : k.unit === 'บาท' ? '฿' + Math.round(v).toLocaleString('en-US') : (k.dec ? v.toFixed(k.dec) : v.toLocaleString('en-US')) + (k.unit === '%' ? '%' : ' ' + k.unit)
