// (v1.0.2417) เป้าทั้งปี (sales_budgets 1 เอกสารต่อปี) — ช่วยตั้งเป้าปีใหม่ในคลิกเดียว
// ปัญหาเดิม: พอขึ้นปีใหม่ เอกสารของปีใหม่ยังไม่มี → ทุกหน้า (ภาพรวม/ตัวชี้วัด/คาดการณ์ส่งมอบ) ขึ้น "ยังไม่ได้ตั้งเป้า"
// และหน้าตั้งเป้าเดิมโชว์เป้าตัวอย่าง (9 ล้าน ฯลฯ) เหมือนเป็นเป้าจริง + แก้ได้แค่เดือนที่ผ่านมาแล้ว
// ที่นี่: ฟังก์ชันล้วน (ทดสอบได้) — แนะนำเป้าจากเป้าปีก่อน หรือจากยอดส่งมอบจริงปีก่อน + เพิ่ม %

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0)
const arr12 = v => (Array.isArray(v) && v.length === 12 ? v.map(num) : null)

// ยอดส่งมอบจริงรายเดือนของปี จากแถวยอดขาย (salesRowsFromBookings) — นับเฉพาะคันที่ส่งมอบ/ตัดตัวเลขแล้ว
export function actualByMonthOf(rows = [], year) {
  const units = Array(12).fill(0), revenue = Array(12).fill(0), foc = Array(12).fill(0)
  for (const r of rows || []) {
    if (!r || !r.delivered) continue
    const d = String(r.date || '')
    if (d.slice(0, 4) !== String(year)) continue
    const m = Number(d.slice(5, 7)) - 1
    if (!(m >= 0 && m < 12)) continue
    units[m]++
    revenue[m] += num(r.salePrice)
    foc[m] += num(r.budgetUsed)
  }
  return { units, revenue, foc }
}

const roundRev = v => (v > 0 ? Math.max(10000, Math.round(v / 10000) * 10000) : 0) // ปัดหลักหมื่น อ่านง่าย
const up = (v, pct) => v * (1 + num(pct) / 100)

// คัดลอกเป้าปีก่อน (+pct%) — คืน null ถ้าปีก่อนไม่ได้ตั้งเป้าอะไรเลย
export function copyPlan(prev, pct = 0) {
  const t = arr12(prev?.targets), u = arr12(prev?.units), f = arr12(prev?.focBudget)
  if (!t && !u) return null
  if (!(t || []).some(v => v > 0) && !(u || []).some(v => v > 0)) return null
  return {
    targets: (t || Array(12).fill(0)).map(v => roundRev(up(v, pct))),
    units: (u || Array(12).fill(0)).map(v => (v > 0 ? Math.ceil(up(v, pct) - 1e-9) : 0)),
    focBudget: (f || Array(12).fill(0)).map(v => roundRev(v)),
  }
}

// ตั้งจากยอดส่งมอบจริงปีก่อน (+pct%) — เดือนที่ปีก่อนไม่มีส่งมอบเลย (เช่นเพิ่งเริ่มใช้ระบบ) ใช้ค่าเฉลี่ยของเดือนที่มีข้อมูลแทน 0
export function planFromActual(actual, pct = 10) {
  const u = actual?.units || [], r = actual?.revenue || [], f = actual?.foc || []
  const months = u.map((v, i) => i).filter(i => u[i] > 0)
  if (!months.length) return null
  const avg = a => months.reduce((s, i) => s + num(a[i]), 0) / months.length
  const fill = (a, i) => (u[i] > 0 ? num(a[i]) : avg(a))
  return {
    targets: Array.from({ length: 12 }, (_, i) => roundRev(up(fill(r, i), pct))),
    units: Array.from({ length: 12 }, (_, i) => Math.max(1, Math.ceil(up(fill(u, i), pct) - 1e-9))),
    focBudget: Array.from({ length: 12 }, (_, i) => roundRev(fill(f, i))),
    filled: 12 - months.length, // จำนวนเดือนที่ใช้ค่าเฉลี่ยแทน
  }
}

// มีเป้าจริงไหม (ตัวเลขใดตัวหนึ่ง > 0)
export function hasPlan(doc) {
  return [doc?.targets, doc?.units].some(a => Array.isArray(a) && a.some(v => num(v) > 0))
}

// ช่วงเตือนตั้งเป้าปีใหม่: 1 ธ.ค.–31 ธ.ค. → ปีหน้า · ม.ค.–ก.พ. → ปีนี้ (ถ้ายังไม่ได้ตั้ง)
export function yearToPlan(today) {
  const s = String(today || ''), y = Number(s.slice(0, 4)), m = Number(s.slice(5, 7))
  if (!y || !m) return null
  if (m === 12) return y + 1
  if (m <= 2) return y
  return null
}

export const sum12 = a => (Array.isArray(a) ? a.reduce((s, v) => s + num(v), 0) : 0)

// (v1.0.2444) แบ่งเป้ารายเดือน (คัน) ให้เซลส์ตามสัดส่วน — ปัดแบบเศษมากได้ก่อน ให้ผลรวมเท่าเป้าเดือนนั้นพอดี
// shares = { ชื่อ: น้ำหนัก } (เช่น ยอดส่งมอบ 12 เดือนล่าสุด) · น้ำหนักทั้งหมด 0 = แบ่งเท่ากัน
export function splitMonthly(total, shares) {
  const names = Object.keys(shares || {})
  const out = Object.fromEntries(names.map(n => [n, 0]))
  const t = Math.max(0, Math.round(Number(total) || 0))
  if (!names.length || !t) return out
  const w = names.map(n => Math.max(0, Number(shares[n]) || 0))
  const W = w.reduce((a, v) => a + v, 0)
  const raw = names.map((n, i) => (W ? w[i] / W : 1 / names.length) * t)
  raw.forEach((v, i) => { out[names[i]] = Math.floor(v) })
  let left = t - names.reduce((a, n) => a + out[n], 0)
  const order = raw.map((v, i) => [v - Math.floor(v), w[i], i]).sort((a, b) => b[0] - a[0] || b[1] - a[1] || a[2] - b[2])
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[names[order[k][2]]]++
  return out
}
