// (v1.0.3335) ทำไมยอดต่างจากช่วงก่อน: แยกว่าใคร รุ่นไหน ช่องทางไหน ทำให้เพิ่มหรือลด (ผลรวมทุกแถวของแต่ละด้าน = ส่วนต่างจริง)
const n = v => Number(v) || 0
/** cur/prev = ใบจองสองช่วง · val = ค่าต่อใบ (จำนวน = 1) · dims = { ชื่อด้าน: ใบ → กลุ่ม }
 *  → { diff, by: [{ dim, up: [{ name, now, was, d }], down }] } · ด้านที่มีกลุ่มเดียวหรือไม่ระบุทั้งหมดไม่บอกอะไร จึงไม่ใส่ */
export function whyMoved(cur = [], prev = [], val = () => 1, dims = {}, top = 3) {
  const by = []
  for (const [dim, of] of Object.entries(dims)) {
    const m = new Map(), put = (rows, i) => rows.forEach(b => { const k = String(of(b) || '').trim() || 'ไม่ระบุ', v = m.get(k) || [0, 0]; v[i] += n(val(b)); m.set(k, v) })
    put(cur, 0); put(prev, 1)
    if (m.size < 2) continue
    const rows = [...m].map(([name, [now, was]]) => ({ name, now, was, d: now - was })).filter(r => r.d).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
    if (rows.length) by.push({ dim, up: rows.filter(r => r.d > 0).slice(0, top), down: rows.filter(r => r.d < 0).slice(0, top) })
  }
  const sum = l => l.reduce((a, b) => a + n(val(b)), 0)
  return { diff: sum(cur) - sum(prev), by }
}
