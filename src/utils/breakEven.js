// (v1.0.3270) จุดคุ้มทุน — ตั้งต้นจากตัวเลขจริงในระบบ ไม่มีข้อมูล = null ให้กรอกเอง · ฟังก์ชันล้วน
import { ymdBangkok } from './format.js'
import { opexEntries, payrollOpexEntries } from './opex.js'
import { hasCost } from './saleCost.js'
import { jobParts } from './partsFlow.js'
const num = v => Number(v) || 0
const avg = l => l.length ? Math.round(l.reduce((a, v) => a + v, 0) / l.length) : null

/** months = เดือนเต็มล่าสุด ['YYYY-MM'] · ym = เดือนนี้ */
export function breakEvenFacts({ sold = [], claims = [], petty = [], partners = [], bills = [], approvals = [], manual = [], pay = [], jobs = [], months = [], ym = '' } = {}) {
  const sumBy = (rows, m) => rows.filter(r => r.month === m).reduce((a, r) => a + r.amt, 0)
  const ox = opexEntries(claims, petty, partners, bills, approvals, manual), px = payrollOpexEntries(pay)
  const costs = months.map(m => ({ op: sumBy(ox, m), pay: sumBy(px, m) })).filter(x => x.op + x.pay > 0)
  const costed = sold.filter(s => months.concat(ym).includes(String(s.date || '').slice(0, 7)) && hasCost(s.cost, s.salePrice))
  const svc = months.map(m => jobs.filter(j => j && !j.deleted && ['done', 'delivered'].includes(j.status) && ymdBangkok(j.doneAt || j.createdAt).slice(0, 7) === m)
    .reduce((a, j) => a + num(j.labor) + jobParts(j).reduce((s, p) => s + (p.price - p.cost) * p.qty, 0), 0)).filter(v => v > 0)
  return {
    fixed: avg(costs.map(x => x.op + x.pay)), fixedMonths: costs.length, noPayroll: costs.length > 0 && !costs.some(x => x.pay > 0),
    gross: avg(costed.map(s => s.salePrice - s.cost)), grossN: costed.length,
    service: avg(svc), serviceMonths: svc.length,
    actual: sold.filter(s => String(s.date || '').slice(0, 7) === ym).length,
  }
}
/** units = null ถ้ายังคำนวณไม่ได้ (ขาดค่าใช้จ่ายหรือกำไรต่อคัน) */
export function breakEven({ fixed, gross, service, actual } = {}) {
  if (fixed == null || !(gross > 0)) return { units: null, profit: null }
  return { units: Math.ceil(Math.max(0, fixed - num(service)) / gross), profit: num(actual) * gross + num(service) - fixed }
}

/** (v1.0.3376) กำไรที่น่าจะจบเดือน = คาดส่งมอบทั้งเดือน (ต่ำสุดถึงสูงสุด) x กำไรต่อคัน + ศูนย์บริการ - ค่าใช้จ่ายคงที่ · null = ข้อมูลยังไม่พอ */
export function monthEndProfit(v = {}, fc = null) {
  const r = breakEven(v)
  if (r.units == null || !fc) return null
  const at = n => Math.round(breakEven({ ...v, actual: n }).profit)
  return { cars: fc.expected, low: fc.worst, high: fc.best, profit: at(fc.expected), min: at(fc.worst), max: at(fc.best), short: Math.max(0, r.units - fc.expected) }
}
