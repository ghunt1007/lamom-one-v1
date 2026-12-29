// (v1.0.3339) ตั้งราคาใหม่ล่วงหน้า: nextPrice + nextFrom (YYYY-MM-DD) ในรุ่นรถ → ถึงวันแล้วทุกหน้าใช้ราคาใหม่เอง ไม่ต้องมีคนมากดตอนเที่ยงคืน
const day = v => { const d = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '' }
const due = (v, today) => Number(v?.nextPrice) > 0 && !!day(v.nextFrom) && day(v.nextFrom) <= today
/** รุ่นรถที่ราคาเป็นของวันนี้ · wasPrice = ราคาก่อนเปลี่ยน */
export function priceToday(v, today) {
  if (!due(v, today)) return v
  const old = Number(v.price) || 0, price = Number(v.nextPrice), out = { ...v, price, wasPrice: old, changedOn: day(v.nextFrom), nextPrice: null, nextFrom: '' }
  for (const k of ['priceMin', 'priceMax']) if (!Number(v[k]) || Number(v[k]) === old) out[k] = price
  return out
}
/** ราคาที่ตั้งไว้ล่วงหน้าและยังไม่ถึงวัน */
export const priceNext = (v, today) => (Number(v?.nextPrice) > 0 && day(v.nextFrom) > today ? { price: Number(v.nextPrice), from: day(v.nextFrom), diff: Number(v.nextPrice) - (Number(v.price) || 0) } : null)
/** ใบเสนอราคาใช้ราคานี้ได้ถึงไหน: ถ้าราคาจะขึ้นก่อนวันหมดอายุปกติ ให้หมดก่อนวันขึ้นราคา 1 วัน */
export function quoteUntil(v, today, normal) {
  const n = priceNext(v, today)
  return n && n.diff > 0 && n.from <= normal ? new Date(Date.parse(n.from) - 864e5).toISOString().slice(0, 10) : normal
}
/** มีคนแก้ราคาเองหลังราคาที่ตั้งล่วงหน้าเริ่มใช้แล้ว → ล้างของเดิม ไม่งั้นราคาที่แก้จะถูกทับ */
export const clearDue = (old, fields, today) => ('price' in fields && !('nextPrice' in fields) && due(old, today) ? { ...fields, nextPrice: null, nextFrom: '' } : fields)
const nm = v => String(v || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '')
/** ใบเสนอที่ยังเปิดอยู่ของรุ่นที่ราคาจะขึ้นภายใน ahead วัน → [{ q, v, next, left }] ขึ้นเร็วสุดก่อน */
export function risingQuotes(quotes = [], cars = [], today = '', ahead = 14) {
  const up = cars.map(v => ({ v, next: priceNext(v, today) })).filter(x => x.next && x.next.diff > 0).map(x => ({ ...x, left: Math.round((Date.parse(x.next.from) - Date.parse(today)) / 864e5) })).filter(x => x.left <= ahead)
  if (!up.length) return []
  const key = x => [x.brand, x.model, x.variant].map(nm).join('|')
  return quotes.filter(q => q && !q.deleted && !q.bookingId && ['draft', 'sent'].includes(q.status) && day(q.validUntil) >= today)
    .map(q => { const x = up.find(u => u.v.id === q.vehicleId || u.v._aka?.includes(q.vehicleId) || (q.brand && key(u.v) === key(q))); return x && { q, ...x } }).filter(Boolean).sort((a, b) => a.left - b.left)
}
