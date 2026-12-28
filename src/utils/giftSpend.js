// (v1.0.3275) "ของแถมเดือนนี้ใช้ไปเท่าไหร่" → มูลค่าของแถมในใบจองของรถที่ขายเดือนนั้น (นับเดือนตัดตัวเลขเหมือนหน้ายอดขาย)
import { deliveredMonth } from './bookingStatus.js'
import { carOf } from './carLabel.js'
import { saleOf } from './saleDoc.js'
import { TH_MONTHS } from './sellerDeliveries.js'

const num = v => Number(v) || 0
const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
const prevYm = ym => { const [y, m] = ym.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}` }

export function giftSpendAsk(q) {
  const s = String(q || '').trim().replace(/[?？]+$/, '').replace(/\s*(?:ครับ|ค่ะ|คะ|คับ)$/, '').trim()
  if (s.length > 50 || !/ของแถม|แถม(?:ของ|ไป|ให้ลูกค้า)/.test(s) || /อะไร|รุ่นไหน|ให้\s*คุณ|ค้าง|ยังไม่|จด/.test(s)) return null
  if (!/(?:ใช้|แถม|หมด|จ่าย)\s*(?:เงิน|ของ)?\s*ไป.*(?:เท่า|กี่บาท|เยอะ)|(?:มูลค่า|ค่า|ต้นทุน|งบ|รวม|ยอด)\s*ของแถม|ของแถม.*(?:กี่บาท|รวม|มูลค่า|หมดไป|ใช้ไป|เท่าไ[หร])|ใครแถม.*(?:เยอะ|มาก|สุด)|เซลส์(?:คน)?ไหนแถม/.test(s)) return null
  return { prev: /เดือน(?:ก่อน|ที่แล้ว)/.test(s), by: /ใคร|เซลส์|คนไหน/.test(s) }
}

export function giftSpendAnswer(bookings = [], { today = '', prev = false, by = false } = {}) {
  const ym = prev ? prevYm(today.slice(0, 7)) : today.slice(0, 7), label = `${TH_MONTHS[Number(ym.slice(5)) - 1]} ${Number(ym.slice(0, 4)) + 543}`
  const cars = bookings.filter(b => b && !b.deleted && deliveredMonth(b) === ym)
  if (!cars.length) return { n: 0, text: `🎁 ${label} ยังไม่มีรถที่ขายแล้ว จึงยังไม่มียอดของแถม` }
  const rows = cars.map(b => { const g = saleOf(b).items.filter(i => num(i.giftValue) > 0); return { b, g, sum: g.reduce((t, i) => t + num(i.giftValue), 0) } }).filter(r => r.sum > 0)
  if (!rows.length) return { n: 0, text: `🎁 ${label} ขาย ${cars.length} คัน แต่ยังไม่มีใบไหนกรอกมูลค่าของแถม\n💡 กรอกได้ในใบจอง ส่วน "ของแถม/อุปกรณ์" ช่องมูลค่าแถม` }
  const total = rows.reduce((t, r) => t + r.sum, 0), all = rows.flatMap(r => r.g), costed = all.filter(i => num(i.cost) > 0)
  const top = (key, val) => { const m = new Map(); key.forEach(([k, v]) => { const r = m.get(k) || { k, n: 0, v: 0 }; r.n++; r.v += v; m.set(k, r) }); return [...m.values()].sort((a, b) => b.v - a.v).slice(0, val) }
  const lines = by
    ? top(rows.map(r => [r.b.salesName || 'ไม่ระบุเซลส์', r.sum]), 8).map((r, i) => `${i + 1}. ${r.k} ${baht(r.v)} (${r.n} คัน เฉลี่ยคันละ ${baht(r.v / r.n)})`)
    : [...top(all.map(i => [String(i.name || 'ไม่ระบุชื่อ').trim(), num(i.giftValue)]), 6).map(r => `• ${r.k} ${r.n} ชิ้น ${baht(r.v)}`),
      ...(r => [`🔝 แถมเยอะสุด: ${r.b.custName || 'ลูกค้า'}${carOf(r.b) ? ' · ' + carOf(r.b) : ''} ${baht(r.sum)}`])([...rows].sort((a, b) => b.sum - a.sum)[0])]
  const miss = cars.length - rows.length
  return { n: rows.length, text: [`🎁 ของแถม${label} รวม ${baht(total)} (${rows.length} คัน เฉลี่ยคันละ ${baht(total / rows.length)})`, ...lines,
    ...(costed.length ? [`💰 ต้นทุนจริงที่กรอกไว้ ${baht(costed.reduce((t, i) => t + num(i.cost), 0))} (${costed.length} จาก ${all.length} ชิ้น)`] : []),
    ...(miss ? [`ℹ️ อีก ${miss} คันไม่มีของแถมหรือยังไม่ได้กรอกมูลค่า`] : [])].join('\n') }
}
