/**
 * (v1.0.3302) ผลตรวจสเปกรถจาก AI — อะไรเติมให้ได้เลย อะไรต้องให้คนดูก่อน
 * สเปกกับราคาผิดแล้วหลุดถึงลูกค้าได้ จึงไม่ให้ AI เขียนทับเอง
 */
const TEXTY = new Set(['strengths', 'weaknesses', 'pros', 'cons', 'highlights', 'reviews', 'summary'])
const blank = x => x === undefined || x === null || x === '' || x === 0 || (Array.isArray(x) && !x.length)
const same = (a, b) => JSON.stringify(a ?? '') === JSON.stringify(b ?? '')

/** @returns {{ safe: object, review: {field, old, now, reason}[] }} */
export function splitAiChanges(car, result) {
  const safe = {}, review = [], seen = new Set()
  for (const c of result?.changes || []) {
    const f = c?.field
    if (!f || f === 'id' || seen.has(f) || !result.vehicle || !(f in result.vehicle)) continue
    seen.add(f)
    const old = car[f], now = result.vehicle[f]
    if (blank(now) || same(old, now)) continue // AI ไม่รู้ ห้ามลบของเดิม
    if (TEXTY.has(f) && blank(old)) safe[f] = now
    else review.push({ field: f, old, now, reason: String(c.reason || '') })
  }
  return { safe, review }
}
