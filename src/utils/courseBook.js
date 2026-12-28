// (v1.0.3309) อบรม: ใครเรียน ใครผ่าน (เดิมลงทะเบียนได้อย่างเดียว ไม่มีที่บันทึกผล ตัวเลขผ่านจึงเป็น 0 ตลอด) · ไฟล์ล้วน
export const RESULTS = { enrolled: ['ลงชื่อแล้ว', 'primary'], in_progress: ['กำลังเรียน', 'warning'], completed: ['ผ่าน', 'success'], failed: ['ไม่ผ่าน', 'danger'] }
export const staffName = s => [s.firstName, s.lastName].filter(Boolean).join(' ') || s.name || s.nickname || ''
/** ใส่คะแนน → ผ่าน/ไม่ผ่านตามเกณฑ์ของหลักสูตร · ไม่มีคะแนนใช้ปุ่มเลือกเอง */
export function withScore(p, score, passScore) {
  if (score === '' || score == null) return { ...p, score: null }
  const n = Math.max(0, Math.min(100, Number(score) || 0))
  return { ...p, score: n, ...(Number(passScore) > 0 ? { status: n >= Number(passScore) ? 'completed' : 'failed' } : {}) }
}
export function addPeople(enrolled = [], picks = []) {
  const has = new Set(enrolled.map(p => p.staffId || p.name))
  return [...enrolled, ...picks.filter(p => p.name && !has.has(p.staffId || p.name) && !enrolled.some(e => e.name === p.name)).map(p => ({ staffId: p.staffId || '', name: p.name, dept: p.dept || '', score: null, status: 'enrolled' }))]
}
export function courseState(c, today) {
  const e = c.enrolled || [], end = c.endDate || c.startDate || '', pending = e.filter(p => !['completed', 'failed'].includes(p.status)).length
  const when = !c.startDate ? 'nodate' : c.startDate > today ? 'next' : end >= today ? 'now' : 'past'
  return { when, n: e.length, passed: e.filter(p => p.status === 'completed').length, failed: e.filter(p => p.status === 'failed').length, pending, needResult: when === 'past' && pending > 0 }
}
export function byPerson(courses = [], today = '') {
  const m = new Map()
  for (const c of courses) for (const p of c.enrolled || []) {
    if (!p.name) continue
    const r = m.get(p.name) || m.set(p.name, { name: p.name, dept: '', items: [] }).get(p.name)
    r.dept ||= p.dept || ''; r.items.push({ id: c.id, title: c.title, date: c.startDate || '', status: p.status, score: p.score ?? null, late: courseState(c, today).when === 'past' && !['completed', 'failed'].includes(p.status) })
  }
  return [...m.values()].map(r => ({ ...r, passed: r.items.filter(i => i.status === 'completed').length, items: r.items.sort((a, b) => b.date.localeCompare(a.date)) })).sort((a, b) => a.name.localeCompare(b.name, 'th'))
}
