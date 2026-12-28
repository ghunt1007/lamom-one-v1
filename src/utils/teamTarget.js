// (v1.0.3309) เป้าทีม: ผลจริงนับจากข้อมูลร้าน นิยามเดียวกับหน้าตัวชี้วัด (เดิมต้องกรอกเอง หน้าแรกเลยโชว์ 0% ทั้งที่ขายได้) · ไฟล์ล้วน
import { kpiActuals, elapsed } from './companyKpi.js'

export const METRICS = {
  units: ['รถที่ขายได้', 'คัน', 'units'], revenue: ['ยอดขายรถ', 'บาท', 'revenue'], service: ['งานบริการที่ปิดแล้ว', 'งาน', 'svcJobs'], leads: ['ลูกค้าใหม่', 'คน', 'newLeads'],
  csat: ['ความพึงพอใจลูกค้า', '%', 'score'], other: ['อื่นๆ', '', ''],
}
/** เป้าของทีมย่อยระบบแยกยอดให้ไม่ได้ จึงกรอกเอง */
export const isAuto = t => !!METRICS[t?.metric]?.[2] && !String(t.team || '').trim() && t.track !== 'manual'
export const fmtMetric = (metric, v) => { const u = METRICS[metric]?.[1] || '', n = Math.round((Number(v) || 0) * 10) / 10; return u === 'บาท' ? '฿' + Math.round(n).toLocaleString('en-US') : n.toLocaleString('en-US') + (u === '%' ? '%' : u ? ' ' + u : '') }
export function monthSpan(ym) { const [y, m] = ym.split('-').map(Number); return { from: `${ym}-01`, to: `${ym}-${new Date(Date.UTC(y, m, 0)).getUTCDate()}`, year: y, m1: m, m2: m } }

/** ใส่ผลจริงให้ทุกเป้า · actual = null คือยังไม่มีข้อมูล (เช่น ยังไม่มีใครให้คะแนน) */
export function withActual(targets, data, today) {
  const memo = {}
  return (targets || []).filter(t => t && !t.deleted).map(t => {
    if (!isAuto(t) || !/^\d{4}-\d{2}$/.test(t.period || '')) return { ...t, auto: false, actual: Number(t.actual) || 0 }
    const a = memo[t.period] ||= kpiActuals(data, monthSpan(t.period), today), v = a[METRICS[t.metric][2]]
    return { ...t, auto: true, actual: t.metric === 'csat' ? v == null ? null : Math.round(v * 200) / 10 : v }
  })
}
/** เทียบกับเวลาที่ผ่านไป ต้นเดือนจะได้ไม่แดงหมด (คะแนนเป็น % ไม่ต้องเฉลี่ยตามวัน) */
export function targetState(t, today) {
  const target = Number(t.target) || 0
  if (!target || t.actual == null) return { pct: null, word: target ? 'ยังไม่มีข้อมูล' : 'ยังไม่ได้ใส่เป้า', tone: 'text-muted' }
  const pct = Math.round(t.actual / target * 100), now = target * (METRICS[t.metric]?.[1] === '%' ? 1 : elapsed(monthSpan(t.period), today)), done = today > monthSpan(t.period).to
  if (t.actual >= target) return { pct, word: 'ถึงเป้าแล้ว', tone: 'success' }
  if (done) return { pct, word: 'ไม่ถึงเป้า', tone: 'danger' }
  if (now <= 0) return { pct, word: 'ยังไม่เริ่ม', tone: 'text-muted' }
  const r = t.actual / now
  return { pct, word: r >= 0.9 ? 'ตามแผน' : 'ช้ากว่าแผน', tone: r >= 0.9 ? 'success' : r >= 0.7 ? 'warning' : 'danger' }
}
