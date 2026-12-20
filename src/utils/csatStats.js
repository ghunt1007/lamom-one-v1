// (v1.0.2599) คะแนนเฉลี่ยตามพนักงานขาย (ผลที่มีชื่อเซลส์ เช่น จากหน้าติดตามรถ) — มากสุดก่อน, คนตอบน้อยอยู่ท้าย
export function csatBySeller(rows = []) {
  const by = new Map()
  for (const r of rows || []) {
    const n = String(r?.salesName || '').trim(), sc = Number(r?.csat)
    if (!n || !(sc >= 1 && sc <= 5)) continue
    const x = by.get(n) || { name: n, n: 0, sum: 0, low: 0 }
    x.n++; x.sum += sc; if (sc <= 3) x.low++
    by.set(n, x)
  }
  return [...by.values()].map(x => ({ ...x, avg: Math.round(x.sum / x.n * 10) / 10 })).sort((a, b) => b.avg - a.avg || b.n - a.n)
}

// (v1.0.2602) คะแนนรวมของร้าน (ย้อนหลัง 365 วัน) ไว้โชว์ในหน้าใบเสนอราคาออนไลน์ — ต้องมีอย่างน้อย 5 คน ไม่บอกชื่อใคร
export function shopRating(rows = [], today = '', { days = 365, min = 5 } = {}) {
  const from = today ? new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10) : ''
  const sc = (rows || []).filter(r => r && !r.deleted && (!from || String(r.date || '').slice(0, 10) >= from)).map(r => Number(r.csat)).filter(n => n >= 1 && n <= 5)
  if (sc.length < min) return null
  return { avg: Math.round(sc.reduce((a, n) => a + n, 0) / sc.length * 10) / 10, n: sc.length }
}
