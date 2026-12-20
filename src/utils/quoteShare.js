// (v1.0.2544) ลิงก์ใบเสนอราคาออนไลน์ — ลูกค้าเปิดดูในมือถือได้ (public/quote.html) + เซลส์รู้ทันทีเมื่อลูกค้าเปิด
// ฟังก์ชันล้วน ใช้ทั้งแอปและ worker (workers/quoteShare.js) · ข้อมูลที่ส่งออกไปหน้าเว็บสาธารณะ = เฉพาะตัวเลขที่ลูกค้าควรเห็น
// (ไม่มีเบอร์ / นามสกุล / โน้ตภายใน / ชื่อบริษัทไฟแนนซ์ภายใน ฯลฯ — เหมือน quoteText)
import { quoteValidThru } from './quoteQuestions.js'
import { carLabel } from './carLabel.js'
import { greetFirst } from '../../workers/greetName.js'
import { PUBLIC_ORIGIN } from './publicLinks.js'

const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'
// รหัสสุ่ม 22 ตัว (เดาไม่ได้) — ใครมีลิงก์เท่านั้นที่เปิดได้
export function newShareToken(rand) {
  let out = ''
  if (!rand && typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const b = new Uint8Array(22); crypto.getRandomValues(b)
    for (const x of b) out += ABC[x % ABC.length]
    return out
  }
  const r = rand || Math.random
  for (let i = 0; i < 22; i++) out += ABC[Math.floor(r() * ABC.length)]
  return out
}
export const validShareToken = t => /^[A-Za-z0-9]{16,40}$/.test(String(t || ''))
export const quoteShareUrl = (token, origin = PUBLIC_ORIGIN) => `${origin}/quote.html?t=${encodeURIComponent(token)}`

const num = v => Math.round(Number(v) || 0)
const clean = (s, n = 80) => String(s == null ? '' : s).replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)

// ใบที่ลูกค้าไม่ควรเปิดได้อีก (ลบ/ยกเลิก/เปลี่ยนรหัสแล้ว)
export function quoteShareClosed(q) {
  return !q || !!q.deleted || q.status === 'cancelled'
}

/** ข้อมูลที่หน้าเว็บสาธารณะแสดง — q = เอกสาร quotations · shop = { name, tel } · today = 'YYYY-MM-DD' */
export function publicQuote(q = {}, { shop = {}, today = '' } = {}) {
  const car = carLabel(q.brand, String(q.model || '').replace(/\s*\(\d{4}\)\s*$/, ''), q.variant) || clean(q.vehicleLabel) || 'รถยนต์'
  const acc = (Array.isArray(q.accessories) ? q.accessories : []).filter(a => a && typeof a === 'object' && clean(a.name))
  const paid = acc.filter(a => !a.free && num(a.price) > 0).map(a => ({ name: clean(a.name, 60), price: num(a.price) }))
  const free = acc.filter(a => a.free).map(a => clean(a.name, 60))
  const listed = num(q.basePrice) + num(q.regFee) + paid.reduce((t, a) => t + a.price, 0) - num(q.discount) - num(q.tradeIn)
  const gap = num(q.finalPrice) > 0 && num(q.basePrice) > 0 ? listed - num(q.finalPrice) : 0
  const vt = quoteValidThru(q)
  const fin = num(q.monthlyPayment) > 0 && num(q.term) > 0
  return {
    no: clean(q.quoteNo, 30),
    name: greetFirst(q.customerName) || '',
    car, color: clean(q.color, 30),
    price: num(q.basePrice), reg: num(q.regFee), acc: paid, free,
    discount: num(q.discount), tradeIn: num(q.tradeIn),
    extra: Math.abs(gap) >= 1 ? -gap : 0, // ติดลบ = ส่วนลดเพิ่มเติม · บวก = ค่าใช้จ่ายอื่น
    total: num(q.finalPrice),
    ...(fin ? { down: num(q.downPayment), monthly: num(q.monthlyPayment), term: num(q.term), ...(q.rate != null && q.rate !== '' ? { rate: Number(q.rate) } : {}) } : {}),
    date: /^\d{4}-\d{2}-\d{2}/.test(q.createdDate || '') ? String(q.createdDate).slice(0, 10) : '',
    validThru: vt.date || '', promo: !!vt.promo,
    expired: !!(vt.date && today && vt.date < today),
    accepted: q.status === 'accepted' || !!q.bookingId,
    sales: clean(String(q.salesperson || '').replace(/^คุณ\s*/, '').split(/\s+/)[0], 30),
    shop: clean(shop.name, 80), tel: /^0\d{8,9}$/.test(String(shop.tel || shop.phone || '')) ? String(shop.tel || shop.phone) : '',
  }
}

// ปุ่มที่ลูกค้ากดตอบจากหน้าใบเสนอ
export const SHARE_REPLIES = {
  book: { label: '✅ สนใจ อยากจอง', say: 'อยากจอง' },
  visit: { label: '📅 ขอนัดดูรถ / ทดลองขับ', say: 'ขอนัดดูรถ/ทดลองขับ' },
  call: { label: '📞 ขอให้โทรกลับ', say: 'ขอให้โทรกลับ' },
  think: { label: '🤔 ขอคิดดูก่อน', say: 'ขอคิดดูก่อน' },
}

// ลูกค้าเปิดลิงก์ → ควรแจ้งเซลส์ไหม (ครั้งแรกเสมอ · ครั้งต่อไปเว้นอย่างน้อย 3 ชม.)
export function shouldNotifyView(q = {}, nowMs = Date.now(), gapH = 3) {
  const last = Date.parse(q.shareNotifiedAt || '')
  return !Number.isFinite(last) || nowMs - last >= gapH * 3600e3
}

const baht = n => '฿' + num(n).toLocaleString('en-US')
// ข้อความ LINE ถึงเซลส์เมื่อลูกค้าเปิดใบเสนอ
export function quoteViewedText(q = {}, views = 1) {
  const who = clean(q.customerName, 60) || 'ลูกค้า'
  const car = clean(q.vehicleLabel, 60) || 'รถ'
  return [`👀 ${who} เปิดดูใบเสนอราคา ${car} อยู่ตอนนี้${views > 1 ? ` (ครั้งที่ ${views})` : ''}`,
    `ราคาสุทธิ ${baht(q.finalPrice)}${num(q.monthlyPayment) > 0 ? ` · ผ่อน ${baht(q.monthlyPayment)}/เดือน` : ''}`,
    q.phone ? `📞 โทรตามตอนนี้เลย กำลังสนใจ: ${q.phone}` : '💬 ทักตามตอนนี้เลย กำลังสนใจ'].join('\n')
}
// ข้อความ LINE ถึงเซลส์เมื่อลูกค้ากดปุ่มตอบ
export function quoteReplyText(q = {}, act = '') {
  const r = SHARE_REPLIES[act]
  if (!r) return ''
  const who = clean(q.customerName, 60) || 'ลูกค้า'
  const car = clean(q.vehicleLabel, 60) || 'รถ'
  return [`🙋 ${who} กด "${r.say}" ในใบเสนอราคา ${car}`,
    act === 'think' ? '💡 ถามว่าติดเรื่องอะไร ราคา ค่างวด หรือรอคุยกับครอบครัว' : q.phone ? `📞 โทรกลับเลย: ${q.phone}` : '💬 ทักกลับเลย'].join('\n')
}

// ป้ายในแอป: ลูกค้าเปิดดูแล้วกี่ครั้ง / กดอะไรไว้
export function quoteViewBadge(q = {}) {
  const n = num(q.shareViews)
  const r = q.shareReply?.act && SHARE_REPLIES[q.shareReply.act]
  if (!n && !r) return ''
  const at = String(q.shareLastViewAt || '')
  const when = at ? (() => { const d = new Date(Date.parse(at) + 7 * 3600e3); return Number.isFinite(d.getTime()) ? ` · ล่าสุด ${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}` : '' })() : ''
  return [n ? `👀 ลูกค้าเปิดดู ${n} ครั้ง${when}` : '', r ? `🙋 ลูกค้ากด "${r.say}"` : ''].filter(Boolean).join(' · ')
}

// ข้อความส่งลูกค้าพร้อมลิงก์
export function quoteShareMessage(q = {}, url = '') {
  const first = greetFirst(q.customerName)
  const car = clean(q.vehicleLabel, 60) || 'รถ'
  return `${first ? `คุณ${first}` : 'สวัสดี'}ค่ะ/ครับ ใบเสนอราคา ${car} เปิดดูรายละเอียดได้ที่ลิงก์นี้เลย\n${url}\nสนใจจองหรือนัดดูรถ กดปุ่มในหน้าใบเสนอได้เลยค่ะ/ครับ`
}
