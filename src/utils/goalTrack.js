// (v1.0.3296) เป้าหมายการเงิน: รถที่ขาย ยอดขาย รายได้บริการ นับจากข้อมูลจริงให้เอง (นิยามเดียวกับหน้าตัวชี้วัด) เป้าอื่นกรอกเอง
import { kpiPeriods, kpiActuals, elapsed } from './companyKpi.js'

export const AUTO_KEY = { units: 'units', revenue: 'revenue', service: 'svcRev' }
export const canAuto = cat => !!AUTO_KEY[cat]
export const isAuto = g => g?.track === 'auto' && canAuto(g.cat)

/** ช่วงปัจจุบันของเป้า: รายเดือน / รายไตรมาส / รายปี */
export function goalPeriod(period, today) {
  const q = 'q' + Math.ceil(+today.slice(5, 7) / 3), id = period === 'รายปี' ? 'year' : period === 'รายไตรมาส' ? q : 'month'
  return kpiPeriods(today).find(p => p.id === id)
}

/** → { value, pct, need, word, tone } · need = ยอดที่ควรถึงวันนี้ · เทียบกับเวลาที่ผ่านไป ต้นเดือนจะได้ไม่ขึ้นแดงหมด */
export function goalState(g, data, today) {
  const p = goalPeriod(g.period, today), target = Number(g.target) || 0
  const value = isAuto(g) ? kpiActuals(data, p, today)[AUTO_KEY[g.cat]] || 0 : Number(g.current) || 0
  const need = target * elapsed(p, today), pct = target ? Math.round(value / target * 100) : null
  if (!target) return { value, pct, need: 0, word: 'ยังไม่ได้ใส่เป้า', tone: 'text-muted' }
  if (value >= target) return { value, pct, need, word: 'ถึงเป้าแล้ว', tone: 'success' }
  const r = value / need
  return { value, pct, need, ...(r >= 0.9 ? { word: 'ตามแผน', tone: 'success' } : r >= 0.7 ? { word: 'ช้ากว่าแผนเล็กน้อย', tone: 'warning' } : { word: 'ช้ากว่าแผน', tone: 'danger' }) }
}
