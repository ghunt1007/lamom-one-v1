// (v1.0.2940) ตารางดอกเบี้ยที่โยนให้ AI อ่าน (เก็บเป็นแคมเปญประเภทไฟแนนซ์) → ใช้คิดค่างวด/ตอบเรทได้ทันที
// เดิมเครื่องคำนวณและคำตอบ "ดอกเบี้ย S07" ดูแค่เรทที่พิมพ์เองในหน้าคำนวณค่างวด · ฟังก์ชันล้วน ใช้ทั้งเว็บ + LINE
import { isActiveOn, normalizeProgram, shortDateTh } from './salesPrograms.js'

const sq = v => String(v || '').toLowerCase().replace(/[\s\-_.()]+/g, '')
const alive = l => (l || []).filter(x => x && !x.deleted)

/** โปรไฟแนนซ์นี้ใช้กับรถคันนี้ไหม · car = "DEEPAL S07 (รุ่นเริ่มต้น)" · โปรที่ระบุยี่ห้ออื่นไม่เอามาปน */
export function rateFits(p, car = '') {
  const c = sq(car), models = (p.models || []).map(sq).filter(Boolean), brand = sq(p.brand)
  if (!c) return true
  if (models.length) return models.some(m => c.includes(m) || m.includes(c) || (brand && m.startsWith(brand) && c.includes(m.slice(brand.length))))
  return !brand || c.includes(brand)
}

/** แถวเรทที่ใช้ได้วันนี้: [{ name, title, down, months, rate, until, models }] · ไม่ระบุงวด = ใช้ได้ทุกงวด (months 0) */
export function programRates(programs = [], { car = '', today = '' } = {}) {
  const out = []
  for (const raw of alive(programs)) {
    if (raw.type !== 'finance') continue
    const p = normalizeProgram(raw)
    if (!isActiveOn(p, today) || !rateFits(p, car)) continue
    for (const r of p.rates || []) {
      if (!(r.rate >= 0) || r.rate > 15 || r.months > 120) continue
      out.push({ name: p.financeCo || p.title || 'ไฟแนนซ์', title: p.title, down: r.down || 0, months: r.months || 0, rate: r.rate, until: p.dateTo || '', models: p.models || [] })
    }
  }
  return out
}

/** เรทต่ำสุดของงวดนี้ที่ดาวน์ถึงเกณฑ์ → แถวเรท | null */
export function bestProgramRate(rows = [], months, down = 0) {
  return (rows || []).filter(r => (!r.months || r.months === Number(months)) && r.down <= Number(down || 0) + 0.01).sort((a, b) => a.rate - b.rate || a.down - b.down)[0] || null
}

/** รวมเรทจากโปรเข้ากับเรทที่ตั้งเอง ให้ที่ที่ใช้แบบ { name, rates: { 60: 1.99 } } อยู่แล้วใช้ต่อได้ · down = ดาวน์ % ที่คิด */
export function withProgramBanks(banks = [], programs = [], { car = '', today = '', down = 20, terms = [48, 60, 72, 84] } = {}) {
  const rows = programRates(programs, { car, today }), by = {}
  for (const name of new Set(rows.map(r => r.name))) {
    const mine = rows.filter(r => r.name === name), rates = {}, info = {}
    for (const t of new Set([...terms, ...mine.map(r => r.months).filter(Boolean)])) { const b = bestProgramRate(mine, t, down); if (b) { rates[t] = b.rate; info[t] = b } }
    if (Object.keys(rates).length) by[name] = { name, rates, info, fromProgram: true }
  }
  return [...alive(banks), ...Object.values(by)]
}

const pct = v => `${Math.round(Number(v) * 100) / 100}%`
/** บรรทัดเรทจากโปร แยกไฟแนนซ์ → ['• กสิกร · S07 — ดาวน์ 25%: 48 งวด 1.99% · ถึง 31/12/2569'] */
export function programRateLines(rows = [], max = 8) {
  const g = new Map()
  for (const r of rows) { const k = [r.name, r.models.join(', '), r.until, r.down].join('|'); if (!g.has(k)) g.set(k, []); g.get(k).push(r) }
  const all = [...g.values()].map(l => l.sort((a, b) => a.months - b.months)).sort((a, b) => Math.min(...a.map(x => x.rate)) - Math.min(...b.map(x => x.rate)))
  const out = all.slice(0, max).map(l => `• ${l[0].name}${l[0].models.length ? ` · ${l[0].models.slice(0, 4).join(', ')}` : ''} —${l[0].down ? ` ดาวน์ ${l[0].down}% ขึ้นไป:` : ''} ${l.map(r => `${r.months ? r.months + ' งวด ' : ''}${pct(r.rate)}`).join(' · ')}${l[0].until ? ` · ถึง ${shortDateTh(l[0].until)}` : ''}`)
  if (all.length > max) out.push(`…และอีก ${all.length - max} ชุด`)
  return out
}
