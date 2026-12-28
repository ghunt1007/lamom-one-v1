// (v1.0.3307) ความรู้สึกทีม: คนหนึ่งนับครั้งล่าสุดของวัน · ไม่มีใครตอบ = ไม่มีค่าเฉลี่ย (เดิมขึ้นหน้า "ปานกลาง") · ไฟล์ล้วน
export const MOODS = [[5, '😄', 'ดีมาก', 'success'], [4, '🙂', 'ดี', 'success'], [3, '😐', 'เฉย ๆ', 'warning'], [2, '😟', 'ไม่ค่อยดี', 'danger'], [1, '😢', 'แย่', 'danger']]
export const moodOf = n => MOODS.find(m => m[0] === Math.round(n)) || null
const avg = l => l.length ? Math.round(l.reduce((s, r) => s + Number(r.score), 0) / l.length * 10) / 10 : null
export function moodDays(rows = []) {
  const m = new Map()
  for (const r of rows) {
    if (!r || r.deleted || !r.date || !(Number(r.score) > 0)) continue
    const k = `${r.date}|${r.uid || r.staff}`, old = m.get(k)
    if (!old || String(r.createdAt || '') >= String(old.createdAt || '')) m.set(k, r)
  }
  return [...m.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)))
}
export function moodBoard(rows, { date, dept = '', people = 0 }) {
  const all = moodDays(rows), day = all.filter(r => r.date === date && (!dept || r.dept === dept))
  const by = {}
  for (const r of all.filter(r => r.date === date)) (by[r.dept && r.dept !== '—' ? r.dept : 'ไม่ระบุแผนก'] ||= []).push(r)
  // แย่ติดกัน 3 ครั้งล่าสุดภายใน 14 วัน = ควรคุยด้วย
  const from = new Date(Date.parse(date) - 13 * 864e5).toISOString().slice(0, 10), who = {}
  for (const r of all) if (r.date <= date && r.date >= from) (who[r.uid || r.staff] ||= []).push(r)
  return {
    day: [...day].sort((a, b) => a.score - b.score), avg: avg(day), count: day.length, rate: people ? Math.min(100, Math.round(all.filter(r => r.date === date).length / people * 100)) : null,
    depts: Object.entries(by).map(([name, l]) => ({ name, avg: avg(l), n: l.length })).sort((a, b) => a.avg - b.avg),
    care: Object.values(who).filter(l => l.length >= 3 && l.slice(0, 3).every(r => r.score <= 2)).map(l => l[0].staff),
    trend: Array.from({ length: 14 }, (_, i) => { const d = new Date(Date.parse(from) + i * 864e5).toISOString().slice(0, 10); return { date: d, avg: avg(all.filter(r => r.date === d && (!dept || r.dept === dept))) } }),
  }
}
