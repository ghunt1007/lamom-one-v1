// (v1.0.2616) ลิงก์ยืนยันนัดทดลองขับ — ลูกค้ากด "✅ ยืนยันมาตามนัด" / "📅 ขอเลื่อนวัน" / "📞 ให้โทรกลับ" ในมือถือ (public/td.html)
// เซลส์รู้ทันทีทาง LINE (ลดนัดแล้วไม่มา) · ฟังก์ชันล้วน ใช้ทั้งแอปและ worker (workers/quoteShare.js)
// ส่งออกเฉพาะที่ลูกค้าควรเห็น: ชื่อเล่น (ชื่อแรก) รุ่นรถ วันเวลา ชื่อร้าน — ไม่มีเบอร์/โน้ตภายใน
import { greetFirst } from '../../workers/greetName.js'
import { PUBLIC_ORIGIN } from './publicLinks.js'

export const tdShareUrl = (token, origin = PUBLIC_ORIGIN) => `${origin}/td.html?t=${encodeURIComponent(token)}`

const clean = (s, n = 80) => String(s == null ? '' : s).replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
const ymd = v => /^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : ''
const hhmm = v => /^\d{1,2}:\d{2}/.test(String(v || '')) ? String(v).slice(0, 5).padStart(5, '0') : ''
const dmyTh = d => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}` : ''
export const TD_CLOSED = ['cancelled', 'no_show', 'noshow', 'deleted']
export const TD_OPEN = ['scheduled', 'confirmed', '']

// (v1.0.2618) นัดเข้าโชว์รูม (appointments: custName/salesperson/purpose/interestedIn) ใช้ลิงก์เดียวกัน → แปลงเป็นรูปเดียวกับ test_drives
export function apptAsTd(a = {}) {
  return { ...a, kind: 'showroom', customerName: a.customerName || a.custName || '', staff: a.staff || a.salesperson || '', model: a.model || a.interestedIn || a.purpose || '' }
}
const isShow = t => t?.kind === 'showroom'
const KIND = t => isShow(t) ? 'นัดเข้าโชว์รูม' : 'ทดลองขับ'

/** คำขอเลื่อนที่ยังไม่ได้ทำ (ร้านเลื่อนวันตามที่ขอแล้ว = ไม่ค้าง) */
export function pendingWish(t = {}) {
  const w = t.moveWish
  if (!w || !ymd(w.date)) return null
  if (ymd(w.date) === ymd(t.date) && (!hhmm(w.time) || hhmm(w.time) === hhmm(t.time))) return null
  return w
}

/** ลิงก์ใช้ไม่ได้แล้ว (ลบ/ยกเลิก/ไม่มา) */
export function tdShareClosed(t) {
  return !t || !!t.deleted || TD_CLOSED.includes(String(t.status || ''))
}

/** ยังตอบได้ไหม (นัดยังไม่เกิด: วันนัด ≥ วันนี้ และยังไม่ขับ/ไม่ยกเลิก) */
export function tdCanReply(t, today) {
  if (tdShareClosed(t)) return false
  if (!TD_OPEN.includes(String(t.status || ''))) return false
  const d = ymd(t.date)
  return !!d && (!today || d >= today)
}

/** (v1.0.2623) ขับ/มาโชว์รูมแล้วไม่เกิน 14 วัน → ลูกค้ากด "ขอใบเสนอราคา" ได้ */
export function tdCanAskQuote(t, today) {
  if (tdShareClosed(t)) return false
  if (!['done', 'completed', 'arrived'].includes(String(t.status || ''))) return false
  const d = ymd(t.date)
  if (!d || !today) return !!d
  const age = (Date.parse(today + 'T00:00:00Z') - Date.parse(d + 'T00:00:00Z')) / 864e5
  return age >= 0 && age <= 14
}

/** ข้อมูลหน้า td.html */
export function publicTd(t = {}, { shop = {}, today = '' } = {}) {
  const d = ymd(t.date)
  const out = {
    first: clean(greetFirst(t.customerName || ''), 30),
    model: clean(t.model, 60) || (isShow(t) ? '' : 'รถยนต์'),
    ...(isShow(t) ? { kind: 'showroom' } : {}),
    date: d, dateTh: dmyTh(d), time: hhmm(t.time),
    shop: { name: clean(shop.name, 80), tel: clean(shop.tel || shop.phone, 20) },
    open: tdCanReply(t, today),
    past: !!d && !!today && d < today,
    done: ['done', 'completed', 'in_progress', 'arrived'].includes(String(t.status || '')),
    confirmed: !!t.custConfirmedAt,
    ...(tdCanAskQuote(t, today) ? { askQuote: true, ...(t.quoteAskAt ? { quoteAsked: true } : {}) } : {}),
  }
  const w = pendingWish(t)
  if (w) out.wish = { date: ymd(w.date), dateTh: dmyTh(ymd(w.date)), time: hhmm(w.time) }
  if (t.tdCallAt) out.asked = true
  return out
}

const who = t => clean(t.customerName, 60) || 'ลูกค้า'
const when = t => `${dmyTh(ymd(t.date))}${hhmm(t.time) ? ' ' + hhmm(t.time) + ' น.' : ''}`
const phoneLine = t => { const ph = String(t.phone || '').trim(); return ph ? `\n📞 ${ph}` : '' }

/** ข้อความแจ้งเซลส์ทาง LINE — act: confirm | move | call · wish = { date, time } */
export function tdReplyText(t = {}, act, wish) {
  const head = `${isShow(t) ? '🏬' : '🚗'} ${who(t)} (${KIND(t)}${clean(t.model, 40) ? ' ' + clean(t.model, 40) : ''} ${when(t)})`
  if (act === 'confirm') return `${head}\n✅ กดยืนยันในลิงก์ว่า "มาตามนัด" แล้ว — ${isShow(t) ? 'เตรียมต้อนรับได้เลย' : 'เตรียมรถให้พร้อมเลย'}`
  if (act === 'move') return `${head}\n📅 ขอเลื่อนเป็น ${wish?.date ? `${dmyTh(ymd(wish.date))}${hhmm(wish.time) ? ' ' + hhmm(wish.time) + ' น.' : ''}` : '-'} — กด ✅ ตกลงเลื่อน หรือพิมพ์ "เลื่อนนัด" ใน LINE${phoneLine(t)}`
  if (act === 'quote') return `${head}\n📄 ${isShow(t) ? 'มาโชว์รูมแล้ว' : 'ทดลองขับแล้ว'} กด "ขอใบเสนอราคา" ในลิงก์ — ออกใบเสนอให้เลย (แตะปุ่มด้านล่าง)${phoneLine(t)}`
  return `${head}\n📞 กด "ให้โทรกลับ" ในลิงก์นัด — โทรหาลูกค้าเลย${phoneLine(t)}`
}

/** ปุ่มตอบเร็วใน LINE ของเซลส์ — ขอเลื่อน = กดเดียวเลื่อนนัดให้ (คำสั่ง "เลื่อนนัดทดลองขับ" เดิม) */
export function tdReplyQuick(t = {}, act, wish) {
  const first = greetFirst(t.customerName || '')
  if (!first || act === 'confirm') return []
  const q = []
  if (act === 'move' && wish && ymd(wish.date)) q.push({ label: '✅ ตกลงเลื่อน', text: `เลื่อนนัด${isShow(t) ? 'โชว์รูม' : 'ทดลองขับ'} ${first} ${ymd(wish.date).slice(8, 10)}/${ymd(wish.date).slice(5, 7)}${hhmm(wish.time) ? ' ' + hhmm(wish.time) : ''}` })
  if (act === 'quote') q.push({ label: '📄 ออกใบเสนอ', text: `ออกใบเสนอ ${first}${clean(t.model, 30) && !isShow(t) ? ' ' + clean(t.model, 30) : ''}`.slice(0, 120) })
  q.push({ label: '✅ โทรแล้ว', text: `โทรแล้ว ${first}` })
  return q
}

/** ต่อท้ายข้อความยืนยันนัดที่ส่งลูกค้า */
export const tdLinkLine = url => url ? `\nกดยืนยัน หรือขอเลื่อนนัดได้ที่ลิงก์นี้ 👉 ${url}` : ''

/** ป้ายสั้นในหน้าทดลองขับ — ลูกค้าตอบอะไรในลิงก์นัด ('' = ยังไม่ตอบ/ไม่มีลิงก์/นัดผ่านแล้ว) */
export function tdReplyBadge(t = {}, today = '') {
  if (!t.shareToken || !tdCanReply(t, today)) return ''
  const w = pendingWish(t)
  if (w) return `📅 ลูกค้าขอเลื่อนเป็น ${dmyTh(ymd(w.date))}${hhmm(w.time) ? ' ' + hhmm(w.time) : ''}`
  if (t.tdCallAt) return '📞 ลูกค้าขอให้โทรกลับ'
  if (t.custConfirmedAt) return '✅ ลูกค้ายืนยันในลิงก์แล้ว'
  if (t.shareLastViewAt) return '👀 ลูกค้าเปิดลิงก์นัดแล้ว'
  return ''
}

// (v1.0.2617) LINE เซลส์: "ลิงก์นัดทดลองขับ วิภา" / "ข้อความนัดทดลองขับ วิภา" / "ลิงก์นัด วิภา" → { q, kind? }
// (v1.0.2618) + "ลิงก์นัดโชว์รูม วิภา" → kind 'showroom'
export function parseTdLinkCmd(t = '') {
  const m = String(t).trim().match(/^(?:ส่ง|ขอ)?\s*(?:(?:ลิงก์|ลิงค์|ลิ้งก์|ลิ้งค์|ลิ้ง|link)\s*(?:ยืนยัน)?\s*นัด\s*(ทดลองขับ|ทดขับ|td|(?:เข้า)?โชว์รูม)?|ข้อความ\s*(?:ยืนยัน)?\s*นัด\s*(ทดลองขับ|ทดขับ|(?:เข้า)?โชว์รูม))\s*(?:ให้|ของ)?\s*(?:คุณ\s*)?(.{2,40})$/i)
  if (!m) return null
  const k = m[1] || m[2] || ''
  return { q: m[3].trim(), ...(k ? { kind: /โชว์รูม/.test(k) ? 'showroom' : 'td' } : {}) }
}

/** นัดทดลองขับที่ยังมาไม่ถึงของลูกค้าคนนี้ (ชื่อบางส่วน หรือเบอร์ ≥ 9 หลัก) — เรียงวันใกล้สุดก่อน */
export function pickTdForLink(rows = [], q = '', today = '') {
  const s = String(q || '').replace(/^(?:คุณ)\s*/, '').trim().toLowerCase()
  const dg = s.replace(/\D/g, '')
  if (!s) return []
  return rows.filter(t => t && tdCanReply(t, today) && (dg.length >= 9 ? String(t.phone || '').replace(/\D/g, '').endsWith(dg.slice(-9)) : String(t.customerName || '').toLowerCase().includes(s)))
    .sort((a, b) => `${ymd(a.date)} ${hhmm(a.time)}`.localeCompare(`${ymd(b.date)} ${hhmm(b.time)}`))
}

/** (v1.0.2624) ลูกค้ากด "ขอใบเสนอราคา" ในลิงก์นัด (14 วัน) แต่ยังไม่มีใบเสนอที่ออกหลังกด — rows = test_drives + apptAsTd(appointments) */
export function quoteAskNeed(rows = [], quotes = [], today = '', hasRecentQuote) {
  if (!today || typeof hasRecentQuote !== 'function') return []
  const dn = d => Date.parse(String(d).slice(0, 10) + 'T00:00:00Z') / 864e5
  return rows.filter(t => {
    if (!t || t.deleted || !/^\d{4}-\d{2}-\d{2}/.test(String(t.quoteAskAt || ''))) return false
    const age = Math.round(dn(today) - dn(t.quoteAskAt))
    return age >= 0 && age <= 14 && !hasRecentQuote({ customerId: t.customerId, phone: t.phone, customerName: t.customerName }, quotes, today, age)
  }).sort((a, b) => String(b.quoteAskAt).localeCompare(String(a.quoteAskAt)))
}
