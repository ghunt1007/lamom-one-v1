// (v1.0.1073) ถามเรื่องใบเสนอราคา: "ใบเสนอราคาค้างอยู่กี่ใบ" / "ใบเสนอราคาไหนใกล้หมดอายุ" / "ใบเสนอราคาที่ยังไม่ได้ส่ง"
// → LAMI สรุปทันทีว่าใบไหนต้องทำอะไรต่อ (ยังไม่ส่ง · ส่งแล้วรอคำตอบ · ใกล้หมดอายุ · ยอมรับแล้วแต่ยังไม่ทำใบจอง) · ฟังก์ชันล้วน ทดสอบได้
import { dmy } from './format.js'
import { custAsk } from './custAsk.js'

const INTENT = /ใบเสนอ|ใบเสนอราคา|quotation|quote/i
// คำสั่งสร้างใบใหม่ ไม่ใช่คำถาม → ให้ตัวสั่งงานจัดการ
// (v1.0.1901) "ใบเสนอ <ชื่อ> ตกลง/ไม่เอา/ส่งแล้ว/ต่ออายุ" = คำสั่งบันทึกผล (quoteResultCmd.js) ไม่ใช่คำถาม
export const RESULT_CMD = /^ใบ\s?เสนอ(?:ราคา)?\s+\S.*?\s(?:ตกลง|ยอมรับ|โอเค|ok|เอา|จะจอง|ไม่เอา|ไม่ตกลง|ปฏิเสธ|ไม่ซื้อ|ยกเลิก|ส่งแล้ว|ส่งให้แล้ว|ต่ออายุ|ขยายเวลา|ต่อเวลา)(?:\s|$)/i
const COMMAND = /สร้าง|ออกใบ|ทำใบ|เปิดใบใหม่|ทำให้|ช่วยทำ|ส่งให้/
// (v1.0.1971) "เดือนนี้ออกใบเสนอกี่ใบ" = ถามจำนวน ไม่ใช่สั่งออกใบ
const COUNT_Q = /กี่\s*ใบ|ได้กี่|ไปกี่|ทั้งหมดกี่/

export function maybeQuoteQuestion(q) {
  const s = String(q || '').trim()
  return s.length >= 5 && s.length <= 80 && !/ใบเสนอ(?:ราคา)?\s*(?:จาก|ของ)?\s*(?:ร้านอื่น|คู่แข่ง|ที่อื่น)|^(?:จด|โน้ต|โน๊ต|บันทึก)\s/.test(s) && INTENT.test(s) && (!COMMAND.test(s) || COUNT_Q.test(s)) && !RESULT_CMD.test(s)
}

// 'expiring' = ถามเฉพาะใบใกล้หมดอายุ · 'unsent' = ยังไม่ส่ง · 'waiting' = รอคำตอบ · 'book' = ยอมรับแล้วรอจอง · 'all' = สรุปทั้งหมด
// (v1.0.1941) "ตกลงแล้วยังไม่จอง" (ไม่มีคำว่าใบเสนอ) = ใบเสนอที่ลูกค้าตกลงแล้วแต่ยังไม่ทำใบจอง
export const AGREED_NOT_BOOKED = /^(?:มี)?(?:ลูกค้า|ใคร)?(?:ที่|คนไหน)?(?:ตกลง|ยอมรับ)(?:ใบเสนอ(?:ราคา)?)?แล้ว(?:แต่)?ยังไม่(?:ได้)?(?:ทำ(?:ใบ)?)?จอง/
// (v1.0.1971) "ลูกค้าคนไหนตกลงแล้ว / ใครตกลงแล้วบ้าง" (ไม่มีคำว่าใบเสนอ) = ใบที่ลูกค้าตกลงแล้ว
export const AGREED_WHO = /^(?:มี)?(?:ลูกค้า|ใคร)(?:ที่|คนไหน|ไหน)?(?:ตกลง|ยอมรับ)(?:ใบเสนอ(?:ราคา)?)?แล้ว(?:บ้าง)?(?:ไหม|มั้ย)?$/
// (v1.0.1976) คำถามสั้นที่ไม่มีคำว่าใบเสนอ แต่หมายถึงใบเสนอ — ใช้ร่วมกันทั้ง LAMI และ LINE
export function quoteShortAsk(q) {
  const flat = String(q || '').replace(/\s+/g, '').replace(/(?:ครับ|ค่ะ|คะ|จ้า|(?<!มา|ถา|[ชธฒต])นะ)+$/, '')
  if (AGREED_NOT_BOOKED.test(flat) || AGREED_WHO.test(flat)) return { focus: 'book' }
  // (v1.0.1972) "ใครยังคิดอยู่บ้าง / ลูกค้าที่ขอคิดดูก่อน" = ใบที่ส่งแล้วรอคำตอบ
  if (/^(?:มี)?(?:ลูกค้า|ใคร)(?:ที่|คนไหน)?(?:ยัง|ขอ)คิด(?:อยู่|ดู)?(?:ก่อน)?(?:บ้าง)?(?:ไหม|มั้ย)?$/.test(flat)) return { focus: 'waiting' }
  // (v1.0.2071) "ลูกค้าที่รอตัดสินใจ / ใครยังไม่ตัดสินใจ" = รอคำตอบเหมือนกัน
  if (/^(?:มี)?(?:ลูกค้า|ใคร)(?:ที่|คนไหน)?(?:รอ|ยังไม่(?:ได้)?)ตัดสินใจ(?:อยู่)?(?:บ้าง)?(?:ไหม|มั้ย)?$/.test(flat)) return { focus: 'waiting' }
  return null
}
export function parseQuoteSpec(q) {
  const short = quoteShortAsk(q)
  if (short) return short
  if (/^ใคร.{0,8}(?:ออก|ทำ)\s*ใบเสนอ(?:ราคา)?.{0,12}(?:เยอะ|มาก)\s*(?:ที่)?สุด/.test(String(q || '').trim())) return { focus: 'outcome', bySeller: true, month: /เดือนนี้/.test(q) }
  if (!maybeQuoteQuestion(q) || custAsk(q)?.topic === 'quote') return null // (v1.0.2873) "ใบเสนอล่าสุดของวิภา"
  const s = String(q)
  // (v1.0.1103) "ลูกค้าที่ยังไม่ได้ส่งใบเสนอราคา" = ถามหาลูกค้า (ให้ opsQuestions ตอบ) ไม่ใช่ใบที่ยังไม่ส่ง
  if (/^(?:ลูกค้า|ใคร|รายชื่อ)/.test(s.trim()) && /ยังไม่(?:ได้|มี)?\s*(?:ทำ|ออก|มี|ให้|ส่ง)\s*ใบเสนอ/.test(s)) return null
  // (v1.0.3129) กรองใบเสนอ: รุ่น / เงินสด-ผ่อน / ส่วนลดเกิน N / มีรถเทิร์น / ดาวน์เฉลี่ย / ใครออกเยอะสุด
  const fl = quoteFilterSpec(s)
  if (fl) return fl
  // (v1.0.1937) ผลของใบเสนอ: "ใบเสนอปิดได้กี่ % / win rate / ไม่เอาเพราะอะไร / ใครปิดใบเสนอได้เยอะสุด"
  // (v1.0.1971) "เดือนนี้ออกใบเสนอกี่ใบ" → ผลใบเสนอของเดือนนี้
  if ((COUNT_Q.test(s) && /ออก|ทำ|เดือนนี้|วันนี้/.test(s)) || /ที่(?:ออก|ทำ)\s*(?:วันนี้|เดือนนี้)/.test(s) || /ยอด.{0,12}เดือนนี้|เดือนนี้.{0,12}ยอด/.test(s)) return { focus: 'outcome', month: /เดือนนี้/.test(s), day: /วันนี้/.test(s) && !/เดือนนี้/.test(s), bySeller: /ใคร|คนไหน|แต่ละคน|รายคน|เซลส์/.test(s) }
  if (/ปิด\s*(?:ได้|การขาย)|win|ไม่เอา|ปฏิเสธ|ไม่ซื้อ|เปอร์เซ็นต์|%|อัตรา|เพราะอะไร|เหตุผล|ทำไม|(?:เยอะ|มาก|ดี)\s*(?:สุด|ที่สุด)/i.test(s)) return { focus: 'outcome', bySeller: /ใคร|คนไหน|แต่ละคน|รายคน|เซลส์|(?:เยอะ|มาก|ดี)\s*(?:สุด|ที่สุด)/.test(s) }
  // (v1.0.1974) "ใบเสนอที่หมดอายุแล้ว" = ใบที่เลยวันหมดอายุไปแล้ว (เดิมได้ใบใกล้หมดอายุ)
  if (/หมด(?:อายุ|เขต)?\s*(?:ไป)?แล้ว|เลย(?:วัน)?หมดอายุ|ที่หมดอายุ(?!.*ใกล้)/.test(s) && !/ใกล้|จะหมด/.test(s)) return { focus: 'expired' }
  if (/ราคา\s*(?:เก่า|เดิม|เปลี่ยน|ไม่ตรง|ขึ้น|ลง|ใหม่)/.test(s)) return { focus: 'oldprice' } // (v1.0.2965)
  if (/ใกล้หมด|หมดอายุ|จะหมด|หมดเขต/.test(s)) return { focus: 'expiring' }
  if (/ยังไม่ส่ง|ยังไม่ได้ส่ง|ร่าง/.test(s)) return { focus: 'unsent' }
  if (/รอ(คำ)?ตอบ|ยังไม่ตอบ|ตามผล|ต้องตาม|ส่งแล้ว/.test(s)) return { focus: 'waiting' }
  if (/ยอมรับ|ตกลง|ทำใบจอง|ยังไม่จอง/.test(s)) return { focus: 'book' }
  return { focus: 'all' }
}

function dayDiff(a, b) {
  const t = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))
  if (!/^\d{4}-\d{2}-\d{2}/.test(a || '') || !/^\d{4}-\d{2}-\d{2}/.test(b || '')) return null
  return Math.round((t(b) - t(a)) / 86400000)
}

const OPEN = ['draft', 'sent']

// แบ่งกลุ่มใบเสนอราคาที่ต้องทำต่อ (ใบที่ลบแล้ว/ปฏิเสธ/หมดอายุถูกข้าม)
export function quoteStats({ quotes = [], today }) {
  const live = quotes.filter(q => q && !q.deleted)
  const open = live.filter(q => OPEN.includes(q.status))
  const left = q => dayDiff(today, String(q.validUntil || '').slice(0, 10))
  const notExpired = q => { const d = left(q); return d == null || d >= 0 }
  const byOld = (a, b) => String(a.sentDate || a.createdDate || '').localeCompare(String(b.sentDate || b.createdDate || ''))
  const unsent = open.filter(q => q.status === 'draft' && notExpired(q)).sort(byOld)
  const waiting = open.filter(q => q.status === 'sent' && notExpired(q)).map(q => ({ ...q, _days: dayDiff(String(q.sentDate || q.createdDate || '').slice(0, 10), today) })).sort(byOld)
  const expiring = open.filter(q => { const d = left(q); return d != null && d >= 0 && d <= 7 }).map(q => ({ ...q, _left: left(q) })).sort((a, b) => a._left - b._left)
  const expired = open.filter(q => !notExpired(q))
  const toBook = live.filter(q => q.status === 'accepted' && !q.bookingId).sort(byOld)
  const openValue = [...unsent, ...waiting].reduce((s, q) => s + (Number(q.finalPrice) || 0), 0)
  return { total: live.length, unsent, waiting, expiring, expired, toBook, openValue, _live: live, _today: today }
}

const baht = n => Math.round(n).toLocaleString('en-US')
const who = q => [q.customerName || 'ลูกค้า', q.vehicleLabel ? String(q.vehicleLabel).trim() : ''].filter(Boolean).join(' · ')
const MAX = 5
function list(rows, fmt) {
  const out = rows.slice(0, MAX).map(q => '• ' + fmt(q))
  if (rows.length > MAX) out.push(`…และอีก ${rows.length - MAX} ใบ`)
  return out
}

// (v1.0.1937) ผลใบเสนอที่ออกใน N วัน: ตกลง (ยอมรับ/จองแล้ว) · ไม่เอา + เหตุผล · ยังรอ · % ปิดได้ (เฉพาะใบที่รู้ผล) · รายเซลส์
export function quoteOutcomeText(quotes = [], today = '', { days = 90, bySeller = false, month = false, day = false } = {}) {
  const from = day && today ? today : month && today ? today.slice(0, 8) + '01' : today ? new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10) : ''
  const span = day ? 'วันนี้' : month ? 'เดือนนี้' : `${days} วันล่าสุด`
  const qs = (quotes || []).filter(q => q && !q.deleted && q.status !== 'cancelled' && String(q.createdDate || '').slice(0, 10) >= from)
  if (!qs.length) return day ? '📄 วันนี้ยังไม่มีใบเสนอราคาออก' : `📄 ยังไม่มีใบเสนอราคาใน${month ? '' : ' '}${span}`
  const won = q => q.status === 'accepted' || !!q.bookingId, lost = q => q.status === 'rejected' && !q.bookingId
  const pct = (w, l) => w + l ? Math.round(w / (w + l) * 100) + '%' : '-'
  const w = qs.filter(won).length, l = qs.filter(lost).length
  const why = {}
  qs.filter(lost).forEach(q => { const k = String(q.rejectReason || 'ไม่ระบุเหตุผล').trim() || 'ไม่ระบุเหตุผล'; why[k] = (why[k] || 0) + 1 })
  const lines = [`📄 ผลใบเสนอราคา ${span}: ออก ${qs.length} ใบ`, `✅ ตกลง/จองแล้ว ${w} · ❌ ไม่เอา ${l} · ⏳ ยังรอ ${qs.length - w - l}`, `🎯 ปิดได้ ${pct(w, l)} (คิดจากใบที่รู้ผลแล้ว)`]
  if (day) return [lines[0], ...qs.slice(0, 15).map(q => `• ${[q.customerName, q.vehicleLabel, q.salesperson && '👤 ' + q.salesperson].filter(Boolean).join(' · ')}`), ...(qs.length > 15 ? [`…อีก ${qs.length - 15} ใบ`] : []), ...(w ? [`✅ ตกลงแล้ว ${w}`] : [])].join('\n') // (v1.0.2879)
  const whyTxt = Object.entries(why).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => `${k} ${n}`).join(' · ')
  if (whyTxt) lines.push(`เหตุผลที่ไม่เอา: ${whyTxt}`)
  if (bySeller) {
    const by = {}
    qs.forEach(q => { const k = String(q.salesperson || '').trim() || '(ไม่ระบุ)'; const r = (by[k] ||= { n: 0, w: 0, l: 0 }); r.n++; if (won(q)) r.w++; else if (lost(q)) r.l++ })
    lines.push('', '👤 รายเซลส์ (ตกลง/ออก):', ...Object.entries(by).sort((a, b) => b[1].w - a[1].w || b[1].n - a[1].n).slice(0, 8).map(([k, r]) => `• ${k}: ${r.w}/${r.n} ใบ · ปิดได้ ${pct(r.w, r.l)}`))
  }
  return lines.join('\n')
}

export function quoteBriefText(st, spec = { focus: 'all' }) {
  const f = spec.focus || 'all'
  if (f === 'filter') return quoteFilterText(st._live || [], st._today || '', spec)
  if (f === 'outcome') return quoteOutcomeText(st._live || [], st._today || '', { bySeller: !!spec.bySeller, month: !!spec.month, day: !!spec.day })
  const lines = []
  const sec = (key, title, rows, fmt, empty) => {
    if (f !== 'all' && f !== key) return
    if (!rows.length) { if (f === key) lines.push(empty); return }
    if (lines.length) lines.push('')
    lines.push(`${title} (${rows.length} ใบ)`, ...list(rows, fmt))
  }
  if (!st.total) return '📄 ยังไม่มีใบเสนอราคาเลย — ถาม LAMI ราคารุ่นที่ลูกค้าสนใจ แล้วกด "📄 ทำใบเสนอราคารุ่นนี้" ได้ทันที'
  sec('book', '✅ ลูกค้ายอมรับแล้ว แต่ยังไม่ทำใบจอง', st.toBook, q => `${who(q)} — กด "📝 จองเลย" ไม่ต้องกรอกซ้ำ`, '✅ ใบที่ลูกค้ายอมรับ ทำใบจองครบแล้ว')
  sec('expiring', '⏳ ใกล้หมดอายุใน 7 วัน', st.expiring, q => `${who(q)} — ${q._left === 0 ? 'หมดวันนี้' : `เหลือ ${q._left} วัน`} (ถึง ${dmy(q.validUntil)})`, '⏳ ไม่มีใบเสนอราคาที่ใกล้หมดอายุใน 7 วัน')
  // (v1.0.2471) แคมเปญในใบจะหมดใน 7 วัน — ใช้เป็นเหตุผลให้ลูกค้าตัดสินใจ
  if (f === 'all' && st._today) sec('promo', '🎯 แคมเปญในใบจะหมดใน 7 วัน', [...st.unsent, ...st.waiting].map(q => ({ ...q, _pl: quotePromoLeft(q, st._today) })).filter(q => q._pl != null && q._pl >= 0 && q._pl <= 7).sort((a, b) => a._pl - b._pl), q => `${who(q)} — ${q._pl === 0 ? 'หมดวันนี้' : `อีก ${q._pl} วัน`} (ถึง ${dmy(String(q.promoUntil).slice(0, 10))}) ชวนจองก่อน`, '')
  sec('waiting', '📞 ส่งแล้ว รอคำตอบ', st.waiting, q => `${who(q)}${q._days != null && q._days > 0 ? ` — ส่งไป ${q._days} วัน` : ''}`, '📞 ไม่มีใบที่ส่งแล้วรอคำตอบ')
  if (f === 'expired') sec('expired', '⌛ หมดอายุแล้ว (ลูกค้ายังไม่ตอบ)', st.expired.map(q => ({ ...q, _ago: dayDiff(String(q.validUntil || '').slice(0, 10), st._today || '') })), q => `${who(q)}${q._ago > 0 ? ` — หมดไป ${q._ago} วัน` : ''} · พิมพ์ "ใบเสนอ ${q.customerName || 'ชื่อ'} ต่ออายุ" หรือ "ไม่เอา"`, '⌛ ไม่มีใบเสนอราคาที่หมดอายุค้างอยู่')
  sec('unsent', '📝 ทำไว้แต่ยังไม่ได้ส่ง', st.unsent, q => `${who(q)} — กด "📤 ส่ง LINE"`, '📝 ส่งครบทุกใบแล้ว ไม่มีใบค้างส่ง')
  if (f === 'all') {
    if (!lines.length) lines.push('👍 ไม่มีใบเสนอราคาค้าง ทุกใบปิดหรือทำใบจองแล้ว')
    if (st.openValue) lines.push('', `💰 มูลค่าที่ยังเปิดอยู่ ${baht(st.openValue)} บาท`)
    if (st.expired.length) lines.push(`⌛ หมดอายุแล้ว ${st.expired.length} ใบ — ถ้าลูกค้ายังสนใจ ทำใบใหม่ด้วยราคา/โปรล่าสุด`)
  }
  return ['📄 ใบเสนอราคาที่ต้องทำต่อ', '', ...lines].join('\n')
}

// (v1.0.2965) "ราคาใหม่กระทบใครบ้าง" → ใบที่ยังเปิดอยู่ ราคาตั้งในใบไม่ตรงกับราคารถในแอปตอนนี้
export function oldPriceQuotes(st, cars = []) {
  const nm = v => String(v || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, ''), key = x => [x.brand, x.model, x.variant].map(nm).join('|')
  const byId = new Map((cars || []).flatMap(v => [v.id, ...(v._aka || [])].map(k => [k, v]))), byKey = new Map((cars || []).map(v => [key(v), v]))
  return [...(st.unsent || []), ...(st.waiting || [])].map(q => {
    const v = (q.vehicleId && byId.get(q.vehicleId)) || byKey.get(key(q)), was = Number(q.basePrice) || 0, now = Number(v?.price) || 0
    return was && now && was !== now ? { q, was, now, diff: now - was } : null
  }).filter(Boolean).sort((a, b) => a.diff - b.diff)
}
export function oldPriceText(st, cars = []) {
  const l = oldPriceQuotes(st, cars)
  if (!l.length) return '✅ ใบเสนอที่ยังเปิดอยู่ ราคาตรงกับราคารถในแอปทุกใบ\n💡 มีราคาใหม่ โยนตารางราคาให้ AI ระบบเทียบให้'
  const down = l.filter(x => x.diff < 0), up = l.filter(x => x.diff > 0).reverse()
  const row = x => `${who(x.q)} · ${baht(x.was)} → ${baht(x.now)}${x.q.phone ? ` · 📞 ${x.q.phone}` : ''}`
  return [`🏷️ ใบเสนอที่ราคาไม่ตรงกับตอนนี้ ${l.length} ใบ`,
    ...(down.length ? [`🎉 ราคาลงแล้ว ${down.length} ใบ — โทรบอกและทำใบใหม่:`, ...list(down, row)] : []),
    ...(up.length ? [`⏰ ราคาขึ้นแล้ว ${up.length} ใบ — ถามผู้จัดการก่อนว่ายังใช้ราคาในใบเดิมได้ไหม:`, ...list(up, row)] : [])].join('\n')
}
export function quoteFollowUps(st, spec = { focus: 'all' }) {
  const out = []
  if (spec.focus !== 'expiring' && st.expiring.length) out.push('ใบเสนอราคาไหนใกล้หมดอายุ')
  if (spec.focus !== 'waiting' && st.waiting.length) out.push('ใบเสนอราคาที่ส่งแล้วรอคำตอบ')
  if (spec.focus !== 'expired' && st.expired.length) out.push('ใบเสนอที่หมดอายุแล้ว')
  out.push('ลูกค้า hot คนไหนยังไม่มีใบเสนอราคา') // (v1.0.2490)
  out.push('โปรเดือนนี้มีอะไรบ้าง')
  return out.slice(0, 3)
}

// ลิงก์ไปหน้าใบเสนอราคาพร้อมตัวกรองสถานะที่ตรงกับคำถาม
export function quotePageQuery(st, spec = { focus: 'all' }) {
  const m = { unsent: 'draft', waiting: 'sent', book: 'accepted', expiring: 'sent' }
  if (spec.focus === 'outcome') return ''
  if (spec.focus !== 'all') return m[spec.focus] || ''
  if (st.toBook.length) return 'accepted'
  if (st.waiting.length) return 'sent'
  if (st.unsent.length) return 'draft'
  return ''
}

// (v1.0.1075) งานวันนี้: ลูกค้ายอมรับแล้วแต่ยังไม่ทำใบจอง + ใบที่เปิดอยู่และหมดอายุภายใน 3 วัน (ไม่ซ้ำกัน)
// (v1.0.1894) เหตุผลที่ลูกค้าไม่เอาตามใบเสนอราคา — ใช้ในปุ่ม "ลูกค้าไม่เอา" (ปิดใบ ไม่ให้เตือนตามอีก)
export const QUOTE_LOST_REASONS = ['ราคาสูงไป', 'ไปซื้อที่อื่น/ยี่ห้ออื่น', 'ไฟแนนซ์ไม่ผ่าน', 'ยังไม่พร้อมซื้อ', 'ติดต่อไม่ได้', 'อื่นๆ']
export function quoteRejectPatch(reason, note = '', today = '') {
  const r = String(reason || '').trim() || 'อื่นๆ'
  const n = String(note || '').trim()
  return { status: 'rejected', rejectReason: r, rejectNote: n, rejectedAt: today }
}
// (v1.0.1893) ใบที่ต้องตามในข้อความ 09:00 ของเซลส์: ตกลงแล้วยังไม่จอง · ใกล้หมดอายุ ≤3 วัน · ส่งแล้วเงียบ ≥5 วัน
// (v1.0.1910) ใบจองส่วนใหญ่มาจาก Sheet (ไม่ผูกใบเสนอ) → ลูกค้าที่จองแล้วยังโดนเตือน "ตกลงแล้วยังไม่ทำใบจอง/ตามผล" ไม่จบ
// ตัดใบเสนอที่ลูกค้ามีใบจอง (ไม่ถอน) ลงวันที่ตั้งแต่วันออกใบเสนอ−3 วันขึ้นไป จับด้วย customerId หรือเบอร์ 9 หลักท้าย
// ใบจองเก่ากว่านั้น = คันก่อน (ลูกค้าซื้อซ้ำ) ไม่นับ · ลูกค้าที่ stage = booking ก็ถือว่าจองแล้ว
export function withoutBooked(quotes = [], { bookings = [], customers = [] } = {}) {
  const ph = x => String(x || '').replace(/\D/g, '').slice(-9)
  const live = (bookings || []).filter(b => b && !b.deleted && !/ถอน|ยกเลิก|cancel/i.test(String(b.status || '')))
  const byId = new Map(), byPh = new Map()
  const add = (m, k, d) => { if (!k) return; if (!m.has(k) || String(d) > String(m.get(k))) m.set(k, d) }
  live.forEach(b => { const d = String(b.bookingDate || b.createdAt || '9999').slice(0, 10); add(byId, b.customerId, d); if (ph(b.phone).length === 9) add(byPh, ph(b.phone), d) })
  const bookingStage = new Set((customers || []).filter(c => c && c.stage === 'booking').map(c => c.id))
  return (quotes || []).filter(q => {
    if (q.customerId && bookingStage.has(q.customerId)) return false
    const from = String(q.createdDate || '').slice(0, 10)
    const since = /^\d{4}-\d{2}-\d{2}$/.test(from) ? new Date(Date.parse(from + 'T00:00:00Z') - 3 * 864e5).toISOString().slice(0, 10) : ''
    const hit = d => d != null && (!since || String(d) >= since)
    return !(hit(q.customerId ? byId.get(q.customerId) : null) || hit(ph(q.phone).length === 9 ? byPh.get(ph(q.phone)) : null))
  })
}

// เหมือน withoutBooked แต่คงใบไว้ (นับรวมทั้งหมดได้) — ใบของลูกค้าที่จองแล้วถือว่าปิดแล้ว (accepted + bookingId 'sheet')
export function markBooked(quotes = [], opts = {}) {
  const keep = new Set(withoutBooked(quotes, opts))
  return (quotes || []).map(q => keep.has(q) || !['draft', 'sent', 'accepted'].includes(q.status) ? q : { ...q, status: 'accepted', bookingId: q.bookingId || 'sheet' })
}

const ph9 = x => { const d = String(x || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : '' }
function lostKeys(customers = []) {
  const ids = new Set(), phones = new Set()
  for (const c of customers || []) if (c && c.isLost && !c.deleted) { if (c.id) ids.add(c.id); const p = ph9(c.phone); if (p) phones.add(p) }
  return { ids, phones }
}
export function quoteFollowItems(quotes = [], today, { quietDays = 5, bookings = null, customers = [], followups = null } = {}) {
  if (bookings) quotes = withoutBooked(quotes, { bookings, customers })
  // (v1.0.1981) ลูกค้าที่บันทึกเสียดีลแล้ว (เช่น LINE "วิภาซื้อที่อื่นแล้ว") ไม่ต้องเตือนตามใบเสนออีก
  const lost = lostKeys(customers)
  if (lost.ids.size || lost.phones.size) quotes = quotes.filter(q => !(q && ((q.customerId && lost.ids.has(q.customerId)) || (ph9(q.phone) && lost.phones.has(ph9(q.phone))))))
  quotes = withoutReplaced(quotes)
  const due = quoteDueToday(quotes, today)
  const seen = new Set(due.map(q => q.id || q))
  // (v1.0.1951) มีนัดโทรถามผลของใบนี้รออยู่ในวันข้างหน้าแล้ว (เช่น "ยังคิดอยู่") → ไม่นับว่า "เงียบ" ซ้ำ
  if (Array.isArray(followups)) for (const f of followups) if (f && !f.deleted && f.status === 'pending' && f.sourceQuotationId && String(f.dueDate || '').slice(0, 10) > today) seen.add(f.sourceQuotationId)
  const st = quoteStats({ quotes, today })
  const quiet = st.waiting.filter(q => q._days != null && q._days >= quietDays && !seen.has(q.id || q)).map(q => ({ ...q, _why: 'quiet' }))
  // (v1.0.1942) เพิ่งหมดอายุ (≤7 วัน) ยังไม่รู้ผล → เตือนต่ออายุ/ถามผล (เดิมหลุดจากทุกรายการเงียบๆ)
  const expired = st.expired.map(q => ({ ...q, _ago: dayDiff(String(q.validUntil || '').slice(0, 10), today) })).filter(q => q._ago != null && q._ago >= 1 && q._ago <= 7).map(q => ({ ...q, _why: 'expired' }))
  return onePerCustomer([...due, ...quiet, ...expired])
}
// (v1.0.2797) ส่งใบใหม่รุ่นเดียวกันให้ลูกค้าคนเดิมแล้ว (ต่อราคา/เปลี่ยนดาวน์) → ใบเก่าไม่ต้องตามอีก ตามใบล่าสุดใบเดียว
// นับเฉพาะใบใหม่ที่ส่งแล้ว/ตกลงแล้ว (ร่างยังไม่ถึงมือลูกค้า) · ใบที่ลูกค้าตกลงแล้วไม่ถูกแทน
const carKey = q => { const w = q.customerId ? 'id:' + q.customerId : ph9(q.phone) ? 'ph:' + ph9(q.phone) : '', m = String(q.model || '').trim().toLowerCase(); return w && m ? `${w}|${m}` : '' }
/** ใบเก่าที่ถูกแทนเมื่อส่งใบ q (คนเดิม รุ่นเดิม ส่งไปแล้วยังไม่ตอบ) → ใช้ปิดนัดตามของใบเก่า */
export const quotesReplacedBy = (q, quotes = []) => { const k = q && carKey(q); return k ? quotes.filter(x => x && !x.deleted && x.id !== q.id && x.status === 'sent' && carKey(x) === k) : [] }
export function withoutReplaced(quotes = []) {
  const key = carKey
  const at = q => `${String(q.createdDate || '').slice(0, 10)}|${typeof q.createdAt === 'string' ? q.createdAt : ''}`
  const newest = new Map()
  for (const q of quotes) {
    if (!q || q.deleted || !['sent', 'accepted'].includes(q.status)) continue
    const k = key(q); if (k && (!newest.has(k) || at(q) > at(newest.get(k)))) newest.set(k, q)
  }
  return quotes.filter(q => { const n = q && q.status !== 'accepted' && newest.get(key(q)); return !n || n === q || at(n) <= at(q) })
}
// (v1.0.2475) ลูกค้าคนเดียวมีหลายใบที่ต้องตาม (ออกใบใหม่แทนใบเก่า/หลายรุ่น) → เตือนครั้งเดียว ใช้เหตุผลที่ด่วนสุด (ใบใหม่สุดถ้าเท่ากัน)
const WHY_RANK = { book: 0, expiring: 1, promo: 2, quiet: 3, expired: 4 }
function onePerCustomer(items) {
  const key = q => q.customerId ? 'id:' + q.customerId : String(q.phone || '').replace(/\D/g, '').length >= 9 ? 'ph:' + String(q.phone).replace(/\D/g, '').slice(-9) : q.customerName ? 'nm:' + String(q.customerName).replace(/^คุณ\s*/, '').trim().toLowerCase() : 'q:' + (q.id || Math.random())
  const best = new Map()
  for (const q of items) {
    const k = key(q), cur = best.get(k)
    if (!cur) { best.set(k, { q, n: 1 }); continue }
    cur.n++
    const r = WHY_RANK[q._why] ?? 9, rc = WHY_RANK[cur.q._why] ?? 9
    if (r < rc || (r === rc && String(q.createdDate || '') > String(cur.q.createdDate || ''))) cur.q = q
  }
  const keep = new Set([...best.values()].map(x => x.q))
  return items.filter(q => keep.has(q)).map(q => { const n = best.get(key(q)).n; return n > 1 ? { ...q, _more: n - 1 } : q })
}
export function quoteDueToday(quotes = [], today, days = 3) {
  const st = quoteStats({ quotes, today })
  const book = st.toBook.map(q => ({ ...q, _why: 'book' }))
  const exp = st.expiring.filter(q => q._left <= days).map(q => ({ ...q, _why: 'expiring' }))
  // (v1.0.2468) แคมเปญในใบเสนอจะหมดใน ≤3 วัน (เช่นโปรสิ้นปี 31/12) — เหตุผลให้ลูกค้าตัดสินใจตอนนี้ (ใบที่ใกล้หมดอายุอยู่แล้วไม่ซ้ำ)
  const inExp = new Set(exp.map(q => q.id || q))
  const promo = [...st.unsent, ...st.waiting].filter(q => !inExp.has(q.id || q)).map(q => ({ ...q, _promoLeft: quotePromoLeft(q, today) }))
    .filter(q => q._promoLeft != null && q._promoLeft >= 0 && q._promoLeft <= days).map(q => ({ ...q, _why: 'promo' })).sort((a, b) => a._promoLeft - b._promoLeft)
  return [...book, ...exp, ...promo]
}
// วันที่แคมเปญในใบเสนอหมด (promoUntil = วันหมดเร็วสุดของแคมเปญที่กดใช้ตอนออกใบ) → เหลือกี่วัน (null = ไม่มีแคมเปญ)
export function quotePromoLeft(q, today) {
  const u = String(q?.promoUntil || '').slice(0, 10)
  return /^\d{4}-\d{2}-\d{2}$/.test(u) && today ? dayDiff(today, u) : null
}
// วันหมดเร็วสุดของแคมเปญที่ใช้ (ไม่มีวันหมด = '')
export function promoUntilOf(programs = []) {
  return (programs || []).map(p => String(p?.dateTo || '').slice(0, 10)).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort()[0] || ''
}

// (v1.0.1909) ทดลองขับแล้วสนใจ (สนใจมาก/อาจจะ) ใน N วันล่าสุด แต่ยังไม่มีใบเสนอราคาเลย → ควรออกใบเสนอวันนี้
// จับคู่ใบเสนอกับลูกค้าด้วย customerId / เบอร์ (9 หลักท้าย) / ชื่อคำแรก · ใบเสนอที่ออกก่อนทดลองขับ ≤30 วันก็นับว่ามีแล้ว
// ลูกค้าที่จองแล้ว/ส่งมอบแล้ว/เสียดีลแล้ว ไม่ต้องเตือน
export function tdNeedQuote(testDrives = [], quotes = [], today, { days = 10, customers = [], bookings = null } = {}) {
  if (!today) return []
  const dn = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5
  const first = x => String(x || '').replace(/^คุณ\s*/, '').trim().split(/\s+/)[0].toLowerCase()
  const ph = x => String(x || '').replace(/\D/g, '').slice(-9)
  const custById = new Map((customers || []).filter(c => c && c.id).map(c => [c.id, c]))
  const qs = (quotes || []).filter(q => q && !q.deleted && q.status !== 'cancelled')
  const out = []
  const seen = new Set()
  ;(testDrives || []).filter(t => t && !t.deleted && ['interested', 'maybe'].includes(t.result))
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
    .forEach(t => {
      const d = String(t.date || '').slice(0, 10)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return
      const ago = dn(today) - dn(d)
      if (ago < 0 || ago > days) return
      const c = t.customerId ? custById.get(t.customerId) : null
      if (c && (c.deleted || c.isLost || ['booking', 'delivered'].includes(c.stage))) return
      if (bookings && withoutBooked([{ customerId: t.customerId, phone: t.phone, createdDate: d }], { bookings }).length === 0) return
      const key = t.customerId || ph(t.phone) || first(t.customerName)
      if (!key || seen.has(key)) return
      seen.add(key)
      const since = new Date((dn(d) - 30) * 864e5).toISOString().slice(0, 10)
      const has = qs.some(q => String(q.createdDate || '').slice(0, 10) >= since && (
        (t.customerId && q.customerId === t.customerId) || (ph(t.phone) && ph(q.phone) === ph(t.phone)) || (first(t.customerName) && first(q.customerName) === first(t.customerName))))
      if (!has) out.push({ name: t.customerName || 'ลูกค้า', model: t.model || '', date: d, ago, result: t.result, staff: t.staff || '', customerId: t.customerId || null })
    })
  return out
}

// (v1.0.2469) วันที่ราคาในใบนี้ใช้ได้จริงสำหรับลูกค้า = วันหมดอายุใบ หรือวันหมดแคมเปญ ถ้าแคมเปญหมดก่อน
export function quoteValidThru(q) {
  const v = String(q?.validUntil || '').slice(0, 10), p = String(q?.promoUntil || '').slice(0, 10)
  const ok = d => /^\d{4}-\d{2}-\d{2}$/.test(d)
  if (ok(p) && (!ok(v) || p < v)) return { date: p, promo: true }
  return { date: ok(v) ? v : '', promo: false }
}

// (v1.0.2483) ลูกค้า Hot ที่ยังไม่จอง/ไม่เสียดีล แต่ยังไม่มีใบเสนอราคาใน 60 วัน → ควรออกใบวันนี้
// จับคู่ใบด้วย customerId / เบอร์ 9 หลักท้าย · ข้าม customerId ที่อยู่ใน skip (เช่นรายการทดลองขับแล้วสนใจ) · ใหม่สุดก่อน
export function hotNeedQuote(customers = [], quotes = [], today, { days = 60, bookings = null, skip = [], limit = 8 } = {}) {
  if (!today) return []
  const ph = x => String(x || '').replace(/\D/g, '').slice(-9)
  const dn = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5
  const since = new Date((dn(today) - days) * 864e5).toISOString().slice(0, 10)
  const qs = (quotes || []).filter(q => q && !q.deleted && q.status !== 'cancelled' && String(q.createdDate || q.createdAt || '').slice(0, 10) >= since)
  const qIds = new Set(qs.map(q => q.customerId).filter(Boolean))
  const qPh = new Set(qs.map(q => ph(q.phone)).filter(p => p.length === 9))
  const skipSet = new Set((skip || []).filter(Boolean))
  return (customers || [])
    .filter(c => c && c.id && !c.deleted && !c.isLost && c.temperature === 'hot' && !['booking', 'delivered'].includes(c.stage) && !skipSet.has(c.id))
    .filter(c => !qIds.has(c.id) && !(ph(c.phone).length === 9 && qPh.has(ph(c.phone))))
    .filter(c => !bookings || withoutBooked([{ customerId: c.id, phone: c.phone, createdDate: today }], { bookings }).length > 0)
    .map(c => ({ c, since: String(c.lastContactAt || c.updatedAt || c.createdAt || '').slice(0, 10) }))
    .sort((a, b) => b.since.localeCompare(a.since))
    .slice(0, limit)
}

// (v1.0.2486) ลูกค้าคนนี้มีใบเสนอราคา (ไม่ยกเลิก) ใน N วันล่าสุดไหม — จับคู่ customerId / เบอร์ 9 หลักท้าย / ชื่อคำแรก
export function hasRecentQuote(who = {}, quotes = [], today, days = 30) {
  if (!today) return false
  const ph = x => String(x || '').replace(/\D/g, '').slice(-9)
  const first = x => String(x || '').replace(/^คุณ\s*/, '').trim().split(/\s+/)[0].toLowerCase()
  const dn = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5
  const since = new Date((dn(today) - days) * 864e5).toISOString().slice(0, 10)
  const p = ph(who.phone), n = first(who.customerName || who.name)
  return (quotes || []).some(q => q && !q.deleted && q.status !== 'cancelled' && String(q.createdDate || q.createdAt || '').slice(0, 10) >= since && (
    (who.customerId && q.customerId === who.customerId) || (p.length === 9 && ph(q.phone) === p) || (n && first(q.customerName) === n)))
}

// (v1.0.2521) 🥊 ลูกค้าเอาใบเสนอราคาร้านอื่นมาให้ดู (โยนเอกสารให้ AI / ส่งรูปทาง LINE) แต่เรายังไม่ออกใบเสนอให้
// docs = ai_documents · ไม่นับใบเสนอของเราที่ออกก่อนวันที่ได้ใบคู่แข่ง · 1 แถวต่อลูกค้า (ใบล่าสุด)
export function rivalNeedQuote(docs = [], quotes = [], customers = [], today, { days = 14, limit = 8 } = {}) {
  if (!today) return []
  const day = d => String(d?.createdAt?.toDate ? d.createdAt.toDate().toISOString() : d?.createdAt || '').slice(0, 10)
  const dn = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5
  const since = new Date((dn(today) - days) * 864e5).toISOString().slice(0, 10)
  const nm = x => String(x || '').replace(/^(?:คุณ|นาย|นางสาว|นาง)\s*/, '').replace(/\s+/g, '').toLowerCase()
  const seen = new Set(), out = []
  const rows = (docs || []).filter(d => d && !d.deleted && d.category === 'rival_quote' && d.rival && day(d) >= since && day(d) <= today)
    .sort((a, b) => day(b).localeCompare(day(a)))
  for (const d of rows) {
    const cid = d.savedTo?.customerId || ''
    const name = d.savedTo?.customerName || d.customerName || ''
    const c = (cid && customers.find(x => x && x.id === cid)) || (nm(name).length >= 3 && customers.find(x => x && !x.deleted && nm([x.firstName, x.lastName].filter(Boolean).join(' ')) === nm(name))) || null
    const key = c?.id || nm(name)
    if (!key || seen.has(key)) continue
    seen.add(key)
    if (c && (c.status === 'lost' || c.isLost || c.bookingDate || c.deliveryDate)) continue
    const who = { customerId: c?.id || '', phone: c?.phone || '', customerName: c ? [c.firstName, c.lastName].filter(Boolean).join(' ') : name }
    const span = Math.max(0, dn(today) - dn(day(d)))
    if (hasRecentQuote(who, quotes, today, span)) continue
    out.push({ c, name: who.customerName || 'ลูกค้า', date: day(d), dealer: d.rival.dealer || '', model: [d.rival.brand, d.rival.model].filter(Boolean).join(' '), discount: Number(d.rival.discount) || 0, by: d.byName || '', docId: d.id })
    if (out.length >= limit) break
  }
  return out
}

// (v1.0.2522) "ใครเอาใบเสนอร้านอื่นมาบ้าง" / "ใบเสนอคู่แข่ง" (LINE + LAMI)
export function isRivalListQuestion(text) {
  const t = String(text || '').trim().replace(/\s+/g, ' ')
  if (t.length > 50) return false
  return /^(?:🥊\s*)?(?:ใบเสนอ(?:ราคา)?\s*(?:คู่แข่ง|ร้านอื่น|ที่อื่น|ดีลเลอร์อื่น|โชว์รูมอื่น)|(?:ใคร|ลูกค้า(?:คนไหน|ที่)?)\s*(?:เอา|ถือ|ได้)?\s*ใบเสนอ(?:ราคา)?\s*(?:คู่แข่ง|ร้านอื่น|ที่อื่น|โชว์รูมอื่น)(?:\s*มา)?|ลูกค้า\s*(?:กำลัง)?\s*เทียบ(?:ราคา)?\s*(?:กับ)?\s*(?:ร้าน|ที่|โชว์รูม)อื่น|คู่แข่ง\s*เสนอ(?:ราคา)?)(?:\s*(?:บ้าง|มีใคร(?:บ้าง)?|ใครบ้าง|มีไหม|มั้ย))?\s*[?？]?$/.test(t)
}
// all = rivalNeedQuote(ไม่นับใบเสนอเรา) · need = rivalNeedQuote(นับใบเสนอเรา) — 30 วัน
export function rivalListText(all = [], need = [], { isOwner = false } = {}) {
  if (!all.length) return '🥊 30 วันที่ผ่านมายังไม่มีใบเสนอราคาร้านอื่นที่ส่งให้ AI อ่าน\n💡 ลูกค้าเอาใบเสนอร้านอื่นมา ถ่ายรูปส่งใน LINE ของร้าน หรือโยนในหน้า 📥 โยนเอกสารให้ AI — เทียบโปรเราให้ทันที'
  const b = n => Number(n || 0).toLocaleString('en-US')
  const d = s => s ? `${s.slice(8, 10)}/${s.slice(5, 7)}/${Number(s.slice(0, 4)) + 543}` : ''
  const lines = [`🥊 ลูกค้าที่เอาใบเสนอร้านอื่นมา (30 วัน): ${all.length} คน · มีใบเสนอเราแล้ว ${all.length - need.length} · ยังไม่มี ${need.length}`]
  if (need.length) lines.push('', '❗ ยังไม่มีใบเสนอของเรา:', ...need.slice(0, 10).map(x => `- ${x.name}${x.model ? ` · ${x.model}` : ''}${x.dealer ? ` · ${x.dealer}` : ''}${x.discount ? ` ลด ${b(x.discount)}` : ''} · ${d(x.date)}${isOwner && (x.c?.assignedTo || x.by) ? ` · ${x.c?.assignedTo || x.by}` : ''}`), ...(need.length > 10 ? [`… อีก ${need.length - 10} คน`] : []), '', '📄 พิมพ์: ออกใบเสนอ <ชื่อ> <รุ่น> · ขอส่วนลดเพิ่ม: ขอส่วนลด <ชื่อ> <บาท>')
  else lines.push('', '✅ ออกใบเสนอของเราให้ครบทุกคนแล้ว')
  return lines.join('\n')
}

// (v1.0.3129) "ใบเสนอรุ่น S07 เดือนนี้ / ใบเสนอเงินสดกี่ใบ / ส่วนลดเกิน 30000 / ใบที่มีรถเทิร์น / ดาวน์เฉลี่ย / ใครออกใบเสนอเยอะสุด"
export function quoteFilterSpec(q) {
  const s = String(q || '').trim()
  if (!/ใบเสนอ/.test(s)) return null
  const out = { focus: 'filter' }
  const m = s.match(/(?:รุ่น\s*)?\b([A-Za-z]{1,3}\s?\d{2,3}[A-Za-z]?)\b/) || s.match(/รุ่น\s*([A-Za-z][A-Za-z0-9 -]{1,14}?)(?=\s|$|เดือน|กี่|ที่)/)
  if (m) out.model = m[1].replace(/\s+/g, '').toUpperCase()
  if (/เงินสด|ซื้อสด|จ่ายสด/.test(s)) out.cash = true
  else if (/ผ่อน|ไฟแนนซ์|จัดไฟ/.test(s)) out.fin = true
  const d = s.match(/ส่วนลด\s*(?:เกิน|มากกว่า|ตั้งแต่|เกินกว่า)\s*([\d,.]+)\s*(พัน|หมื่น|แสน|k)?/i)
  if (d) out.minDisc = Number(d[1].replace(/,/g, '')) * ({ พัน: 1e3, หมื่น: 1e4, แสน: 1e5, k: 1e3, K: 1e3 }[d[2]] || 1)
  if (/เทิร์น|รถเก่า(?:มา)?แลก|เทรด/.test(s)) out.trade = true
  if (/ดาวน์\s*เฉลี่ย|เฉลี่ย.{0,6}ดาวน์/.test(s)) out.avgDown = true
  if (/^ใคร.{0,8}(?:ออก|ทำ)\s*ใบเสนอ.{0,12}(?:เยอะ|มาก|เยอะที่|มากที่)\s*สุด/.test(s)) return { focus: 'outcome', bySeller: true, month: /เดือนนี้/.test(s) }
  if (!out.model && !out.cash && !out.fin && out.minDisc == null && !out.trade && !out.avgDown) return null
  if (/เดือนนี้/.test(s)) out.month = true
  return out
}
export function quoteFilterText(live = [], today = '', spec = {}) {
  const num = v => Number(v) || 0
  const disc = q => num(q.discount) || Math.max(0, num(q.basePrice) - num(q.finalPrice))
  const ym = String(today).slice(0, 7)
  let rows = live.filter(q => q && !q.deleted)
  const tags = []
  if (spec.month) { rows = rows.filter(q => String(q.createdDate || '').slice(0, 7) === ym); tags.push('เดือนนี้') }
  if (spec.model) { const k = spec.model.toUpperCase(); rows = rows.filter(q => [q.model, q.vehicleLabel].join(' ').toUpperCase().replace(/\s+/g, '').includes(k)); tags.push('รุ่น ' + spec.model) }
  if (spec.cash) { rows = rows.filter(q => q.payType === 'cash'); tags.push('เงินสด') }
  if (spec.fin) { rows = rows.filter(q => q.payType !== 'cash'); tags.push('ผ่อน') }
  if (spec.minDisc != null) { rows = rows.filter(q => disc(q) > spec.minDisc); tags.push(`ส่วนลดเกิน ${baht(spec.minDisc)} บาท`) }
  if (spec.trade) { rows = rows.filter(q => num(q.tradeIn) > 0); tags.push('มีรถเทิร์น') }
  const head = `📄 ใบเสนอราคา${tags.length ? ' ' + tags.join(' · ') : ''}`
  if (!rows.length) return `${head}: ยังไม่มีใบที่ตรงเงื่อนไข`
  const st = { accepted: '✅', sent: '📞', draft: '📝', rejected: '❌' }
  const lines = [`${head}: ${rows.length} ใบ`]
  if (spec.avgDown) {
    const fin = rows.filter(q => q.payType !== 'cash' && num(q.downPayment) > 0)
    if (!fin.length) return `${head}: ยังไม่มีใบผ่อนที่ใส่เงินดาวน์`
    const avg = Math.round(fin.reduce((a, q) => a + num(q.downPayment), 0) / fin.length)
    const pct = fin.filter(q => num(q.finalPrice) > 0).map(q => num(q.downPayment) / num(q.finalPrice) * 100)
    lines.splice(0, 1, `💵 ดาวน์เฉลี่ยในใบเสนอ${tags.length ? ' ' + tags.join(' · ') : ''}: ${baht(avg)} บาท (จาก ${fin.length} ใบที่ผ่อน)`)
    if (pct.length) lines.push(`≈ ${Math.round(pct.reduce((a, b) => a + b, 0) / pct.length)}% ของราคารถ`)
    return lines.join('\n')
  }
  const sorted = rows.slice().sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))
  lines.push(...list(sorted, q => `${st[q.status] || '•'} ${who(q)}${disc(q) ? ` · ลด ${baht(disc(q))}` : ''}${num(q.tradeIn) ? ` · เทิร์น ${baht(num(q.tradeIn))}` : ''}${q.salesperson ? ` · ${q.salesperson}` : ''}`))
  const ok = rows.filter(q => q.status === 'accepted').length
  if (ok) lines.push('', `✅ ลูกค้าตกลงแล้ว ${ok} ใบ`)
  return lines.join('\n')
}
