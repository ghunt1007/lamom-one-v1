// (v1.0.3366) รายการเดินบัญชีครบไหม: ยอดคงเหลือของแต่ละบรรทัดต้องต่อจากบรรทัดก่อนหน้า ต่อไม่ติด = มีรายการขาดหาย · ไฟล์ล้วน
const cents = v => Math.round(Number(v) * 100)
const has = r => Number.isFinite(r?.balance) && Number.isFinite(Number(r?.amount))

/** เลขบัญชี 4 ตัวท้ายจากหัวไฟล์ ('' = ไม่เจอ) */
export function acctOf(table = []) {
  for (const r of table.slice(0, 25)) {
    const line = r.map(c => String(c ?? '')).join(' ')
    const m = /(?:บัญชี|account|a\/c)/i.test(line) && /(?:^|[^\d])((?:[\dxX*][- ]?){9,14}\d)(?!\d)/.exec(line)
    if (m) { const d = m[1].replace(/[^\dxX*]/g, ''); if (d.length >= 10 && d.length <= 15 && /\d{4}$/.test(d)) return d.slice(-4) }
  }
  return ''
}

/** ไม่สนลำดับแถว (ธนาคารเรียงใหม่ก่อนหรือเก่าก่อนก็ได้) → null เมื่อไฟล์ไม่มียอดคงเหลือ
 *  { open, close, from, to, gaps: [{ from, to, diff }] } · diff = เงินสุทธิของรายการที่ขาด */
export function bankChain(rows = []) {
  const list = rows.filter(has).map(r => ({ d: String(r.date).slice(0, 10), after: cents(r.balance), before: cents(r.balance) - cents(r.amount) })).sort((a, b) => a.d.localeCompare(b.d))
  if (!list.length || list.length < rows.length) return null
  // แต่ละแถวคือเส้นจากยอดก่อนไปยอดหลัง · วันที่ครบ ยอดที่เปิดและปิดของวันเหลืออย่างละหนึ่ง (ลำดับแถวในวันไม่สำคัญ)
  const days = [...new Set(list.map(r => r.d))].map(d => {
    const n = new Map(), rows = list.filter(r => r.d === d)
    for (const r of rows) { n.set(r.before, (n.get(r.before) || 0) + 1); n.set(r.after, (n.get(r.after) || 0) - 1) }
    const pick = sign => [...n].flatMap(([v, k]) => Array(Math.max(0, k * sign)).fill(v))
    return { d, n, open: pick(1), close: pick(-1) }
  })
  const drop = (l, v) => { const i = l.indexOf(v); return i < 0 ? l : l.filter((_, k) => k !== i) }, sum = l => l.reduce((a, v) => a + v, 0)
  const gaps = [], add = (from, to, diff) => gaps.push({ from, to, diff: diff / 100 })
  // at = ยอดที่เป็นไปได้หลังจบวันก่อน (วันที่เข้าออกเท่ากันพอดี เริ่มจากยอดไหนในวันนั้นก็ได้ จึงมีได้หลายค่า)
  let at = null, first = null
  days.forEach((x, i) => {
    const near = l => { const v = [...at][0]; return l.reduce((a, o) => Math.abs(o - v) < Math.abs(a - v) ? o : a) }, next = days[i + 1], can = x.open.length ? x.open : [...x.n.keys()]
    const fit = at ? can.filter(v => at.has(v)) : can
    if (!fit.length) { fit.push(near(can)); add(days[i - 1].d, x.d, fit[0] - [...at][0]) }
    if (first == null && (x.open.length || !next)) first = fit[0]
    if (!x.open.length) { at = new Set(fit); return }
    const end = x.close.find(v => next?.open.includes(v)) ?? x.close.find(v => next?.n.has(v)) ?? x.close.at(-1), rest = drop(x.open, fit[0])
    if (rest.length) add(x.d, x.d, sum(rest) - sum(drop(x.close, end)))
    at = new Set([end])
  })
  return { open: first / 100, close: [...at][0] / 100, from: days[0].d, to: days.at(-1).d, gaps }
}
/** แยกตามบัญชี เฉพาะแถวที่รู้เลขบัญชีและมียอดคงเหลือ → [{ acct, ...bankChain }] */
export function chainsByAcct(txns = []) {
  const by = {}
  for (const t of txns) if (t?.acct && has(t) && !t.deleted) (by[t.acct] ||= []).push(t)
  return Object.entries(by).map(([acct, l]) => ({ acct, ...bankChain(l) }))
}
