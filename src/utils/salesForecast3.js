/**
 * (v1.0.3261) คาดยอด 3 เดือนถัดไป จากเดือนที่จบแล้วเท่านั้น (เดือนนี้ยังไม่จบจึงไม่เอามาคิด)
 * = ค่าเฉลี่ย 3 เดือนล่าสุด + แนวโน้มเทียบ 3 เดือนก่อนหน้า · มียอดไม่ถึง 3 เดือนที่จบแล้ว → null (ข้อมูลไม่พอ ไม่เดา)
 */
export function salesForecast3(rows, today) {
  const [y, m] = String(today).split('-').map(Number)
  const key = off => { const d = new Date(Date.UTC(y, m - 1 + off, 1)); return d.toISOString().slice(0, 7) }
  const sum = {}
  for (const r of rows || []) { const k = String(r.date || '').slice(0, 7); if (k) sum[k] = (sum[k] || 0) + (Number(r.salePrice) || 0) }
  const past = [-6, -5, -4, -3, -2, -1].map(o => sum[key(o)] || 0)
  if (past.filter(v => v > 0).length < 3) return null
  const avg = a => a.reduce((x, v) => x + v, 0) / a.length
  const early = past.slice(0, 3), late = avg(past.slice(3))
  // ครึ่งแรกไม่มียอดเลย = เพิ่งเริ่มใช้ระบบ ไม่ใช่ยอดพุ่ง → ไม่คิดแนวโน้ม
  const slope = early.every(v => v > 0) ? (late - avg(early)) / 3 : 0
  return [1, 2, 3].map(k => ({ ym: key(k), sales: Math.max(0, Math.round(late + slope * (k + 2))), forecast: true }))
}
