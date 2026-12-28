// (v1.0.3270) ชนิดพลังงานของรถที่ขายจริง — จับคู่ชื่อรุ่นในใบจองกับแคตตาล็อก · ไม่ชัด = "ไม่ทราบ" ไม่เดา · ฟังก์ชันล้วน
const key = s => String(s || '').toUpperCase().replace(/[^A-Z0-9ก-๙]/g, '')
export const FUEL_GROUPS = { BEV: 'ไฟฟ้า 100%', PLUG: 'เสียบปลั๊ก + เครื่องยนต์', HEV: 'ไฮบริด', ICE: 'น้ำมัน', '': 'ไม่ทราบ' }

export function fuelGroup(f) {
  const t = String(f || '').toUpperCase()
  if (!t) return ''
  if (/PHEV|REEV|EREV/.test(t)) return 'PLUG'
  if (/BEV|^EV$/.test(t)) return 'BEV'
  if (/HEV|HYBRID/.test(t)) return 'HEV'
  return 'ICE'
}
const bare = m => String(m || '').replace(/\(.*?\)/g, ' ').replace(/\s+(EV|BEV|REEV|PHEV|HEV)\s*$/i, '').trim()
const spaced = s => ` ${String(s || '').toUpperCase().replace(/[^A-Z0-9ก-๙]+/g, ' ').trim()} `
/** s = { brand, model (รวมรุ่นย่อยได้) } · cars = แคตตาล็อก → กลุ่มพลังงาน หรือ '' */
export function fuelOfSale(s = {}, cars = []) {
  const b = key(s.brand), words = spaced(`${s.brand || ''} ${s.model || ''} ${s.variant || ''}`), full = key(words)
  if (!key(s.model)) return ''
  const hit = []
  for (const c of cars) {
    const cb = key(c.brand), m = key(bare(c.model)), sameBrand = b ? cb.includes(b) || b.includes(cb) : full.includes(cb)
    if (!m || (b && !sameBrand)) continue
    // ชื่อรุ่นสั้น ("6", "V") ต้องตรงทั้งคำและรู้ยี่ห้อ ไม่งั้นเลขปีจะกลายเป็นชื่อรุ่น
    if (m.length < 3 ? sameBrand && words.includes(` ${m} `) : full.includes(m)) hit.push({ c, len: m.length })
  }
  if (!hit.length) return ''
  const long = Math.max(...hit.map(h => h.len)), best = hit.filter(h => h.len === long).map(h => h.c)
  const only = list => { const g = new Set(list.map(c => fuelGroup(c.fuel))); return g.size === 1 ? [...g][0] : '' }
  if (only(best)) return only(best)
  // รุ่นเดียวกันมีหลายพลังงาน (S05) → ดูคำที่เขียนในใบจองก่อน แล้วค่อยดูชื่อรุ่นย่อย
  if (/REEV|EREV|PHEV/.test(full)) return 'PLUG'
  if (/BEV/.test(full) || / EV /.test(words)) return 'BEV'
  if (/HEV|HYBRID/.test(full)) return 'HEV'
  const vs = best.filter(c => key(c.variant) && full.includes(key(c.variant)))
  if (!vs.length) return ''
  const vl = Math.max(...vs.map(c => key(c.variant).length))
  return only(vs.filter(c => key(c.variant).length === vl))
}
/** rows = ยอดขาย [{ date, brand, model }] · months = ['YYYY-MM'] → รายเดือน + รวม + รายรุ่น */
export function fuelMix(rows = [], cars = [], months = []) {
  const byM = new Map(months.map(m => [m, {}])), total = {}, models = new Map(), memo = new Map()
  for (const s of rows) {
    const m = byM.get(String(s.date || '').slice(0, 7))
    if (!m) continue
    const k = `${s.brand}|${s.model}`
    if (!memo.has(k)) memo.set(k, fuelOfSale(s, cars))
    const g = memo.get(k), name = [s.brand, s.model].filter(Boolean).join(' ') || 'ไม่ระบุรุ่น'
    m[g] = (m[g] || 0) + 1; total[g] = (total[g] || 0) + 1
    const x = models.get(name) || { name, group: g, n: 0 }; x.n++; models.set(name, x)
  }
  const sum = o => Object.values(o).reduce((a, v) => a + v, 0)
  return { months: months.map(m => ({ ym: m, n: sum(byM.get(m)), by: byM.get(m) })), total, n: sum(total), models: [...models.values()].sort((a, b) => b.n - a.n) }
}
