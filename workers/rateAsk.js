// (v1.0.2597) ขอคะแนนหลังรับรถทาง LINE — รับรถแล้ว 3–10 วัน ยังไม่ให้คะแนน ยังไม่เคยขอ → ส่งลิงก์ติดตามรถ (มีดาวให้กด)
// ส่งเฉพาะลูกค้าที่ผูก LINE แล้ว ไม่เลิกรับ/ไม่บล็อก · เปิดสวิตช์ inbox_auto.rateAskLine ก่อน (ปิดไว้เป็นค่าเริ่มต้น)
// ทำงานช่วง 11:00–11:59 น. (cron ทุก 10 นาที) · จด rateAskedAt ก่อนส่ง → ขอครั้งเดียวต่อใบจอง
import { greetFirst } from './greetName.js'
import { carLabel } from '../src/utils/carLabel.js'
import { bookingTrackUrl } from '../src/utils/bookingShare.js'

export const RATE_ASK_HOUR = 11
export const RATE_ASK_MAX = 30
const UID = /^U[0-9a-f]{10,40}$/i
const TOKEN = /^[A-Za-z0-9]{16,40}$/
const day = v => { const s = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '' }
const dayNum = d => Math.round(Date.parse(d + 'T00:00:00Z') / 864e5)

export const RATE_BOOKING_FIELDS = ['status', 'customerId', 'custName', 'brand', 'model', 'actualDeliveryDate', 'deliveryDate', 'lineUserId', 'lineOptOut', 'lineBlockedAt', 'rated', 'rateAskedAt', 'shareToken', 'deleted']
export const RATE_CUSTOMER_FIELDS = ['firstName', 'bookingId', 'lineUserId', 'lineOptOut', 'lineBlockedAt', 'deleted']

export function rateAskText(b = {}, link = '', name = '') {
  const hi = name ? `สวัสดีครับคุณ${name}` : 'สวัสดีครับ'
  const car = carLabel(b.brand, b.model)
  return `${hi} ใช้${car ? ` ${car}` : 'รถใหม่'}มาหลายวันแล้ว เป็นอย่างไรบ้างครับ 🚗\nรบกวนให้คะแนนการบริการของเราสัก 1 นาทีนะครับ (กดดาว 1–5 ได้เลย) ความเห็นของคุณช่วยให้เราดูแลลูกค้าได้ดีขึ้นครับ 🙏\n⭐ ${link}\nมีอะไรสงสัยเรื่องการใช้รถ ตอบกลับข้อความนี้ได้เลยครับ`
}

/** คืน [{ id, to, text, needToken }] — รับรถแล้ว 3–10 วัน · ยังไม่ให้คะแนน · ยังไม่เคยขอ · ผูก LINE */
export function pickRateAsks({ bookings = [], customers = [], today, max = RATE_ASK_MAX, newToken }) {
  const byId = new Map(), byBooking = new Map()
  for (const c of customers) { if (!c || c.deleted) continue; byId.set(c.id, c); if (c.bookingId) byBooking.set(c.bookingId, c) }
  const out = [], seen = new Set()
  for (const b of bookings) {
    if (!b || b.deleted || !b.id || b.status !== 'ส่งมอบแล้ว' || Number(b.rated?.score) >= 1 || b.rateAskedAt) continue
    const on = day(b.actualDeliveryDate) || day(b.deliveryDate)
    if (!on) continue
    const age = dayNum(today) - dayNum(on)
    if (age < 3 || age > 10) continue
    const c = byId.get(b.customerId) || byBooking.get(b.id) || null
    const to = b.lineUserId || c?.lineUserId
    if (!UID.test(to || '') || [b, c].some(d => d && (d.lineOptOut === true || d.lineBlockedAt)) || seen.has(to)) continue
    seen.add(to)
    const has = TOKEN.test(String(b.shareToken || ''))
    const tok = has ? b.shareToken : (newToken ? newToken() : '')
    if (!TOKEN.test(tok)) continue
    out.push({ id: b.id, to, token: tok, needToken: !has, text: rateAskText(b, bookingTrackUrl(tok), greetFirst(c?.firstName || b.custName)) })
    if (out.length >= max) break
  }
  return out
}

/** deps: { enabled, hour, today, list(col, fields), pushLine(to,text)→bool, mark(id, fields)→bool, newToken() } */
export async function runRateAsk(deps) {
  if (!deps?.enabled || !deps.pushLine) return { sent: 0, skipped: 'off' }
  if (deps.hour !== RATE_ASK_HOUR) return { sent: 0, skipped: 'hour' }
  const [bookings, customers] = await Promise.all([deps.list('bookings', RATE_BOOKING_FIELDS), deps.list('customers', RATE_CUSTOMER_FIELDS)])
  let sent = 0, failed = 0
  for (const s of pickRateAsks({ bookings, customers, today: deps.today, newToken: deps.newToken })) {
    const at = new Date().toISOString()
    if (!(await deps.mark(s.id, { rateAskedAt: at, ...(s.needToken ? { shareToken: s.token, shareAt: at } : {}) }))) continue // จดก่อนส่ง กันส่งซ้ำ
    if (await deps.pushLine(s.to, s.text)) sent++
    else failed++
  }
  return { sent, failed }
}
