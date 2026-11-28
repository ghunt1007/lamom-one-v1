// (v1.0.1580) ไฟแนนซ์แต่ละบริษัทปกติอนุมัติกี่วัน (มัธยฐาน วันส่งเคส → วันผ่าน, 6 เดือนล่าสุด, ≥3 เคส)
// ใช้ทั้งเว็บและ worker (LINE 09:00 "รอ 5 วัน · ปกติ ~2 วัน") — ห้าม import ไฟล์ที่ผูกกับเบราว์เซอร์
const ymd = v => { const s = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '' }
const med = a => { const x = [...a].sort((p, q) => p - q); return x.length % 2 ? x[(x.length - 1) / 2] : Math.round((x[x.length / 2 - 1] + x[x.length / 2]) / 2) }

export function finApproveDays(bookings = [], today = '', { months = 6, min = 3 } = {}) {
  const from = today ? new Date(Date.parse(today + 'T00:00:00Z') - Math.round(months * 30.5) * 86400000).toISOString().slice(0, 10) : ''
  const gaps = new Map()
  for (const b of bookings || []) {
    if (!b || b.deleted) continue
    const co = String(b.financeCo || '').trim(), sd = ymd(b.submitDate), ad = ymd(b.approveDate)
    if (!co || !sd || !ad || ad < sd || (from && sd < from)) continue
    const k = co.toLowerCase()
    if (!gaps.has(k)) gaps.set(k, [])
    gaps.get(k).push(Math.round((Date.parse(ad) - Date.parse(sd)) / 86400000))
  }
  const out = new Map()
  for (const [k, g] of gaps) if (g.length >= min) out.set(k, { days: med(g), n: g.length })
  return out
}

// "ปกติ ~2 วัน" เมื่อรอนานกว่าค่าปกติของบริษัทนั้น · ไม่รู้ค่าปกติ/ยังไม่เกิน = ''
export function finSlowNote(speed, co, waited) {
  const s = speed && co ? speed.get(String(co).trim().toLowerCase()) : null
  return s && waited > s.days ? `ปกติ ~${s.days} วัน` : ''
}
