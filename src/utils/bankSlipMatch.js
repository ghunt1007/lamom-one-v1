// (v1.0.2907) 🏧 เงินเข้าใน Statement ร้าน ↔ สลิปในใบจองที่รอการเงินตรวจ → ยืนยันรับเงินได้ในกดเดียว
// จับคู่เมื่อยอดตรงเป๊ะ และวันโอนห่างกันไม่เกิน 1 วัน (โอนดึกธนาคารลงวันถัดไป) · เงินเข้า 1 แถวใช้ได้กับสลิปเดียว
// ยอดเดียวกันวันเดียวกันแต่เงินเข้าน้อยกว่าจำนวนสลิป = ไม่รู้ของใคร → ไม่ยืนยันให้ บอกให้ตรวจเอง
import { waitingSlips } from './paySlips.js'

const DAY = 864e5
const day = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? Date.parse(String(v).slice(0, 10) + 'T00:00:00Z') : NaN
const cents = v => Math.round((Number(v) || 0) * 100)

/** txns = [{ date, amount, desc }] (เงินเข้า = บวก) → { ok: [{ b, slips, txns }], unsure: [b], wait } */
export function bankSlipMatch(txns = [], bookings = []) {
  const money = (txns || []).map((t, i) => ({ t, i, at: day(t?.date), c: cents(t?.amount) })).filter(x => x.c > 0 && Number.isFinite(x.at) && !x.t.matched)
  const want = []
  for (const b of bookings || []) {
    if (!b || b.deleted || ['ถอนจอง', 'ยกเลิก'].includes(b.status)) continue
    for (const s of waitingSlips(b)) {
      const at = day(s.paidAt), req = day(b.paymentVerifyRequestedAt)
      want.push({ b, s, c: cents(s.amount), fits: x => Number.isFinite(at) ? Math.abs(x.at - at) <= DAY : Number.isFinite(req) && x.at <= req + DAY && x.at >= req - 3 * DAY })
    }
  }
  const taken = new Set(), got = new Map(), unsure = new Set()
  for (const w of want) {
    if (!w.c) continue
    const cand = money.filter(x => x.c === w.c && w.fits(x))
    if (!cand.length) continue
    // คู่แข่งยอดเดียวกันที่แย่งเงินเข้าก้อนเดียวกัน
    const rivals = want.filter(o => o !== w && o.c === w.c && cand.some(x => o.fits(x)))
    const free = cand.filter(x => !taken.has(x.i))
    if (!free.length || new Set([w, ...rivals].flatMap(o => money.filter(x => x.c === o.c && o.fits(x)).map(x => x.i))).size < rivals.length + 1) { unsure.add(w.b); continue }
    const best = free.sort((a, z) => Math.abs(a.at - (day(w.s.paidAt) || a.at)) - Math.abs(z.at - (day(w.s.paidAt) || z.at)))[0]
    taken.add(best.i); got.set(w, best.t)
  }
  const ok = []
  for (const b of new Set(want.map(w => w.b))) {
    const mine = want.filter(w => w.b === b), hit = mine.filter(w => got.has(w))
    if (hit.length === mine.length && !unsure.has(b)) ok.push({ b, slips: mine.map(w => w.s), txns: hit.map(w => got.get(w)) })
    else if (hit.length) unsure.add(b)
  }
  return { ok, unsure: [...unsure], wait: new Set(want.map(w => w.b)).size }
}
const baht = v => Number(v || 0).toLocaleString('en-US')
const dm = v => { const [y, m, d] = String(v || '').slice(0, 10).split('-'); return d ? `${d}/${m}/${Number(y) + 543}` : '' }
export function bankSlipLines(m, { max = 10 } = {}) {
  if (!m || !(m.ok.length || m.unsure.length)) return []
  const name = b => `${b.custName || 'ลูกค้า'}${b.bookingNo ? ` (${b.bookingNo})` : ''}`
  return [
    ...(m.ok.length ? [`💸 เงินเข้าตรงกับสลิปที่รอตรวจ ${m.ok.length} ใบ:`, ...m.ok.slice(0, max).map(x => `• ${name(x.b)} · ${x.slips.map(s => baht(s.amount)).join(' + ')} บาท · เข้าบัญชี ${x.txns.map(t => dm(t.date)).join(', ')}`), ...(m.ok.length > max ? [`…อีก ${m.ok.length - max} ใบ`] : [])] : []),
    ...(m.unsure.length ? [`🤔 ยอดซ้ำกันหรือเงินเข้าไม่ครบทุกสลิป ตรวจเอง ${m.unsure.length} ใบ: ${m.unsure.slice(0, 6).map(name).join(', ')}`] : []),
  ]
}
