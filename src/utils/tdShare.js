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
export const TD_CLOSED = ['cancelled', 'no_show', 'deleted']
export const TD_OPEN = ['scheduled', 'confirmed', '']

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

/** ข้อมูลหน้า td.html */
export function publicTd(t = {}, { shop = {}, today = '' } = {}) {
  const d = ymd(t.date)
  const out = {
    first: clean(greetFirst(t.customerName || ''), 30),
    model: clean(t.model, 60) || 'รถยนต์',
    date: d, dateTh: dmyTh(d), time: hhmm(t.time),
    shop: { name: clean(shop.name, 80), tel: clean(shop.tel || shop.phone, 20) },
    open: tdCanReply(t, today),
    past: !!d && !!today && d < today,
    done: ['done', 'completed', 'in_progress'].includes(String(t.status || '')),
    confirmed: !!t.custConfirmedAt,
  }
  const w = t.moveWish
  if (w && ymd(w.date)) out.wish = { date: ymd(w.date), dateTh: dmyTh(ymd(w.date)), time: hhmm(w.time) }
  if (t.tdCallAt) out.asked = true
  return out
}

const who = t => clean(t.customerName, 60) || 'ลูกค้า'
const when = t => `${dmyTh(ymd(t.date))}${hhmm(t.time) ? ' ' + hhmm(t.time) + ' น.' : ''}`
const phoneLine = t => { const ph = String(t.phone || '').trim(); return ph ? `\n📞 ${ph}` : '' }

/** ข้อความแจ้งเซลส์ทาง LINE — act: confirm | move | call · wish = { date, time } */
export function tdReplyText(t = {}, act, wish) {
  const head = `🚗 ${who(t)} (ทดลองขับ ${clean(t.model, 40) || '-'} ${when(t)})`
  if (act === 'confirm') return `${head}\n✅ กดยืนยันในลิงก์ว่า "มาตามนัด" แล้ว — เตรียมรถให้พร้อมเลย`
  if (act === 'move') return `${head}\n📅 ขอเลื่อนเป็น ${wish?.date ? `${dmyTh(ymd(wish.date))}${hhmm(wish.time) ? ' ' + hhmm(wish.time) + ' น.' : ''}` : '-'} — ตอบตกลงแล้วแก้วันในหน้าทดลองขับ หรือพิมพ์ "เลื่อนนัด" ใน LINE${phoneLine(t)}`
  return `${head}\n📞 กด "ให้โทรกลับ" ในลิงก์นัด — โทรหาลูกค้าเลย${phoneLine(t)}`
}

/** ต่อท้ายข้อความยืนยันนัดที่ส่งลูกค้า */
export const tdLinkLine = url => url ? `\nกดยืนยัน หรือขอเลื่อนนัดได้ที่ลิงก์นี้ 👉 ${url}` : ''

/** ป้ายสั้นในหน้าทดลองขับ — ลูกค้าตอบอะไรในลิงก์นัด ('' = ยังไม่ตอบ/ไม่มีลิงก์/นัดผ่านแล้ว) */
export function tdReplyBadge(t = {}, today = '') {
  if (!t.shareToken || !tdCanReply(t, today)) return ''
  const w = t.moveWish
  if (w && ymd(w.date)) return `📅 ลูกค้าขอเลื่อนเป็น ${dmyTh(ymd(w.date))}${hhmm(w.time) ? ' ' + hhmm(w.time) : ''}`
  if (t.tdCallAt) return '📞 ลูกค้าขอให้โทรกลับ'
  if (t.custConfirmedAt) return '✅ ลูกค้ายืนยันในลิงก์แล้ว'
  if (t.shareLastViewAt) return '👀 ลูกค้าเปิดลิงก์นัดแล้ว'
  return ''
}
