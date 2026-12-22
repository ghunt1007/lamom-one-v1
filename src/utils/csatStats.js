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

// (v1.0.2745) ความพึงพอใจล่าสุดของลูกค้าคนหนึ่ง (จากหน้า CSAT / ลิงก์ติดตามรถ / แบบประเมินกระดาษที่ AI อ่าน) — จับด้วยรหัสลูกค้า หรือเบอร์ 9 หลักท้าย
export function csatOfCustomer(rows = [], c = {}) {
  const p9 = v => String(v || '').replace(/\D/g, '').slice(-9)
  const ph = p9(c?.phone)
  const mine = (rows || []).filter(r => r && !r.deleted && Number(r.csat) > 0 && ((c?.id && r.customerId === c.id) || (ph.length === 9 && p9(r.phone) === ph)))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
  const r = mine[0]
  if (!r) return null
  const n = Math.max(1, Math.min(5, Math.round(Number(r.csat))))
  return { csat: n, nps: typeof r.nps === 'number' ? r.nps : null, comment: String(r.comment || '').slice(0, 120), date: String(r.date || '').slice(0, 10), low: n <= 3, count: mine.length }
}
export function csatCustomerLine(x, dmy = d => d) {
  if (!x) return ''
  return `⭐ ความพึงพอใจล่าสุด ${'★'.repeat(x.csat)}${'☆'.repeat(5 - x.csat)} ${x.csat}/5${x.date ? ` · ${dmy(x.date)}` : ''}${x.comment ? ` · "${x.comment}"` : ''}${x.count > 1 ? ` (ประเมิน ${x.count} ครั้ง)` : ''}${x.low ? ' — ⚠️ คะแนนต่ำ ดูแลเป็นพิเศษ' : ''}`
}
