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
