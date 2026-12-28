// (v1.0.3304) ตารางทดลองขับรายวัน + เช็กนัดซ้อน · ไฟล์ล้วน
const LIVE = t => t && !t.deleted && !['cancelled', 'no_show'].includes(t.status)
const min = s => { const m = /^(\d{1,2}):(\d{2})/.exec(String(s || '')); return m ? +m[1] * 60 + +m[2] : null }
const key = s => String(s || '').toLowerCase().replace(/\s+/g, '')
const LEN = 30

/** แถวรายชั่วโมงของวันหนึ่ง: ชั่วโมง 9–17 เสมอ และเพิ่มชั่วโมงอื่นถ้ามีนัดจริง · นัดที่ไม่ใส่เวลาอยู่แถวท้าย */
export function dayRows(drives, day) {
  const mine = (drives || []).filter(t => t && !t.deleted && String(t.date || '').slice(0, 10) === day)
  const by = new Map(Array.from({ length: 9 }, (_, i) => [i + 9, []])), none = []
  for (const t of mine) { const m = min(t.time); if (m === null) none.push(t); else { const h = Math.floor(m / 60); by.has(h) ? by.get(h).push(t) : by.set(h, [t]) } }
  const rows = [...by].sort((a, b) => a[0] - b[0]).map(([h, list]) => ({ time: `${String(h).padStart(2, '0')}:00`, list: list.sort((a, b) => min(a.time) - min(b.time)) }))
  return none.length ? [...rows, { time: '', list: none }] : rows
}

/** นัดที่เวลาทับกันและใช้รถรุ่นเดียวกันหรือเซลส์คนเดียวกัน → { t, same: 'car' | 'staff' } · คนละรุ่นคนละเซลส์นัดพร้อมกันได้ */
export function driveClash(drives, x) {
  const a = min(x.time)
  if (a === null) return null
  const hit = (drives || []).filter(t => LIVE(t) && t.id !== x.id && String(t.date || '').slice(0, 10) === x.date && !['done', 'completed'].includes(t.status))
    .filter(t => { const b = min(t.time); return b !== null && a < b + (Number(t.duration) || LEN) && b < a + (Number(x.duration) || LEN) })
  const car = hit.find(t => !key(t.model) || !key(x.model) || key(t.model) === key(x.model)) /* ไม่รู้รุ่น = ถือว่าอาจใช้คันเดียวกัน */, staff = hit.find(t => key(t.staff) && key(t.staff) === key(x.staff))
  return car ? { t: car, same: 'car' } : staff ? { t: staff, same: 'staff' } : null
}
