// (v1.0.3352) สัญญา: วันสุดท้ายที่ต้องแจ้งไม่ต่อมาก่อนวันหมดสัญญาเสมอ และสัญญาที่ต่อเองจะเลื่อนรอบไปเรื่อยๆ · ไฟล์ล้วน
import { addMonths } from './ruleChecks.js'

const ymd = v => String(v || '').slice(0, 10)
const minus = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') - n * 864e5).toISOString().slice(0, 10)
export const RENEW = { 1: 'ต่อเองทุกเดือน', 12: 'ต่อเองทุกปี', 24: 'ต่อเองทุก 2 ปี', 36: 'ต่อเองทุก 3 ปี' }
/** วันหมดของรอบที่ใช้อยู่ตอนนี้ (นับจากวันหมดฉบับจริง วันที่ 31 จึงไม่เพี้ยน) */
export function contractEnd(c, today) {
  const end = ymd(c?.endDate), step = Number(c?.renewMonths) || 0
  if (!end || !step || end >= today) return end
  for (let k = 1; k < 600; k++) { const d = addMonths(end, step * k); if (d >= today) return d }
  return end
}
/** วันที่ต้องตัดสินใจ: มีเงื่อนไขแจ้งล่วงหน้า = วันสุดท้ายที่แจ้งได้ · รอบนี้เลยวันแจ้งแล้วแต่ต่อเอง = วันแจ้งของรอบถัดไป */
export function contractDecide(c, today) {
  const end = contractEnd(c, today), n = Number(c?.noticeDays) || 0, step = Number(c?.renewMonths) || 0
  if (!end) return ''
  let by = minus(end, n)
  if (step) for (let k = 1; by < today && k < 600; k++) by = minus(addMonths(ymd(c.endDate), step * k), n)
  return by
}
