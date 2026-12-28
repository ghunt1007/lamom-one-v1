// (v1.0.3306) ตรวจ 5ส · ไฟล์ล้วน
export const FIVE_S = [['s1', 'สะสาง', '🗑', 'แยกของจำเป็นกับไม่จำเป็น ทิ้งของที่ไม่ใช้'], ['s2', 'สะดวก', '📐', 'วางเป็นที่ หยิบง่าย มีป้ายบอก'], ['s3', 'สะอาด', '🧹', 'พื้น โต๊ะ อุปกรณ์สะอาด'], ['s4', 'สุขลักษณะ', '✨', 'รักษา 3ส แรกไว้ได้ต่อเนื่อง'], ['s5', 'สร้างนิสัย', '🔄', 'ทุกคนทำเองโดยไม่ต้องเตือน']]
const r1 = n => Math.round(n * 10) / 10
/** เฉลี่ยเฉพาะข้อที่ให้คะแนนแล้ว (0 = ยังไม่ตรวจ) */
export const fiveSAvg = s => { const v = FIVE_S.map(([k]) => Number(s?.[k]) || 0).filter(n => n > 0); return v.length ? r1(v.reduce((a, b) => a + b, 0) / v.length) : null }
export function fiveSRows(areas = [], { due = '' } = {}) {
  const rows = areas.map(a => {
    const scores = a.scores || {}, avg = fiveSAvg(scores), lastAudit = avg == null ? '' : a.lastAudit || ''
    const history = Array.isArray(a.history) && a.history.length ? a.history : avg == null ? [] : [{ date: lastAudit, scores, note: a.note || '' }]
    const prev = history.length > 1 ? fiveSAvg(history[history.length - 2].scores) : null
    return { ...a, scores, avg, lastAudit, history, last: history[history.length - 1] || null, diff: prev == null || avg == null ? 0 : r1(avg - prev), isDue: !lastAudit || lastAudit <= due }
  }).sort((a, b) => b.isDue - a.isDue || (a.avg ?? 0) - (b.avg ?? 0))
  const done = rows.filter(a => a.avg != null)
  return { rows, avg: done.length ? r1(done.reduce((x, a) => x + a.avg, 0) / done.length) : null, low: done.filter(a => a.avg < 3.5).length, due: rows.filter(a => a.isDue).length }
}
