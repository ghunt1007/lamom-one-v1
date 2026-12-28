// (v1.0.3295) ภารกิจแข่งยอดขาย: นับจากรถที่ขายจริงในช่วงแข่ง (เดิมกดซิงก์แล้วนับทุกคันตั้งแต่เปิดร้าน คะแนนจึงเกินจริง)
import { ymdBangkok } from './format.js'

const nm = s => String(s || '').replace(/\s+/g, '').toLowerCase()
export const startOf = c => c.startDate || ymdBangkok(c.createdAt) || ''
export const isAuto = c => c.type === 'sales' && c.status !== 'completed'

/** sales = แถวยอดขายกลาง (soldDate = วันที่นับเป็นยอดขาย) */
export function salesScores(c, sales = []) {
  const from = startOf(c), to = c.endDate || '9999'
  const n = {}
  for (const s of sales) if (s.delivered && s.soldDate && s.soldDate >= from && s.soldDate <= to) n[nm(s.salesName)] = (n[nm(s.salesName)] || 0) + 1
  return (c.participants || []).map(p => ({ ...p, progress: n[nm(p.name)] || 0 }))
}
/** ผลที่ต้องโชว์: อันดับ + ถึงเป้าหรือยัง + ช่วงเวลา (before ยังไม่เริ่ม · on กำลังแข่ง · over หมดเวลาแล้วรอสรุป · done) */
export function challengeView(c, sales, today) {
  const people = (isAuto(c) ? salesScores(c, sales) : [...(c.participants || [])]).sort((a, b) => (b.progress || 0) - (a.progress || 0))
  const phase = c.status === 'completed' ? 'done' : startOf(c) > today ? 'before' : c.endDate && c.endDate < today ? 'over' : 'on'
  return { people, phase, winners: people.filter(p => c.target > 0 && p.progress >= c.target) }
}
