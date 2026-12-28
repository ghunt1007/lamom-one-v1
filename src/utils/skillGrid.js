// (v1.0.3306) ตารางทักษะจากรายชื่อพนักงานจริง (เดิมพิมพ์ชื่อเพิ่มเองทีละคน) · ไฟล์ล้วน
const nm = s => String(s || '').replace(/\s+/g, ' ').trim(), GONE = ['inactive', 'resigned', 'ลาออก']
const full = s => nm(`${s.firstName || ''} ${s.lastName || ''}`) || nm(s.name)
export const LEVELS = [['—', 'ยังไม่ให้ระดับ', 'var(--surface-2)'], ['1', 'เริ่มต้น ต้องมีพี่เลี้ยง', '#ef444466'], ['2', 'ทำได้ มีคนตรวจ', '#f59e0b66'], ['3', 'ชำนาญ ทำเองได้', '#10b98166'], ['4', 'สอนคนอื่นได้', '#0f9d6c']]
/** พนักงานที่ทำงานอยู่ทุกคน + แถวเดิมที่ชื่อไม่ตรงกับใคร (old) · docId = ที่เก็บระดับ ('' = ยังไม่มี) */
export function skillGrid({ staff = [], records = [], skills = [] }) {
  const alive = r => (r || []).filter(x => x && !x.deleted), recs = alive(records), used = new Set()
  const people = alive(staff).filter(s => !GONE.includes(s.status) && full(s)).map(s => {
    const name = full(s), r = recs.find(x => !used.has(x.id) && (x.staffId ? x.staffId === s.id : nm(x.name) === name || (s.nickname && nm(x.name) === nm(s.nickname))))
    if (r) used.add(r.id)
    return { staffId: s.id, docId: r?.id || '', name, role: nm(s.position) || nm(s.role) || nm(s.dept), dept: nm(s.dept), levels: r?.skills || {} }
  }).concat(recs.filter(r => !used.has(r.id)).map(r => ({ staffId: r.staffId || '', docId: r.id, name: nm(r.name), role: nm(r.role), dept: '', levels: r.skills || {}, old: true })))
  const cols = alive(skills).map(k => {
    const v = people.filter(p => !p.old).map(p => Number(p.levels[k.id]) || 0).filter(Boolean)
    return { ...k, rated: v.length, solo: v.filter(n => n >= 3).length, teach: v.filter(n => n === 4).length }
  })
  // เสี่ยง = ให้ระดับแล้วแต่มีคนทำเองได้ไม่ถึง 2 คน (คนเดียวลาคืองานหยุด)
  return { people, cols, risk: cols.filter(c => c.rated && c.solo < 2), unrated: cols.filter(c => !c.rated).length }
}
