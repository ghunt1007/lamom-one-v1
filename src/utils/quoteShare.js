// (v1.0.2544) ลิงก์ใบเสนอราคาออนไลน์ — ลูกค้าเปิดดูในมือถือได้ (public/quote.html) + เซลส์รู้ทันทีเมื่อลูกค้าเปิด
// ฟังก์ชันล้วน ใช้ทั้งแอปและ worker (workers/quoteShare.js) · ข้อมูลที่ส่งออกไปหน้าเว็บสาธารณะ = เฉพาะตัวเลขที่ลูกค้าควรเห็น
// (ไม่มีเบอร์ / นามสกุล / โน้ตภายใน / ชื่อบริษัทไฟแนนซ์ภายใน ฯลฯ — เหมือน quoteText)
import { stockForModel } from './orderNeeds.js'
import { colorMatch } from './stockLeads.js'
import { quoteValidThru } from './quoteQuestions.js'
import { carLabel } from './carLabel.js'
import { greetFirst } from '../../workers/greetName.js'
import { PUBLIC_ORIGIN } from './publicLinks.js'
import { OCC_DOCS, docsFor } from './finDocList.js'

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
  plan: { label: '💬 อยากได้ค่างวดแบบนี้', say: 'ขอปรับดาวน์/งวด' },
  renew: { label: '🔄 ขอราคาและโปรล่าสุด', say: 'ขอราคาล่าสุด' }, // (v1.0.2568) ใบหมดอายุแล้ว
  ask: { label: '❓ ถามพนักงานขาย', say: 'ถามคำถาม' }, // (v1.0.2604) พิมพ์คำถามเอง
}

// (v1.0.2556) ลูกค้าลองปรับดาวน์/งวดเองในหน้าใบเสนอ — สูตรเดียวกับใบเสนอ (flat rate บนยอดหลังหักดาวน์) ดอกเบี้ยตามใบเดิม
export const PLAN_TERMS = [36, 48, 60, 72, 84]
export function planMonthly(total, down, term, rate) {
  const t = Math.round(Number(total) || 0), d = Math.round(Number(down) || 0), n = Math.round(Number(term) || 0), r = Number(rate)
  if (t <= 0 || d < 0 || d >= t || !PLAN_TERMS.includes(n) || !Number.isFinite(r) || r < 0 || r > 30) return 0
  const loan = t - d
  return Math.round(loan * (1 + r / 100 * n / 12) / n)
}

// ลูกค้าเปิดลิงก์ → ควรแจ้งเซลส์ไหม (ครั้งแรกเสมอ · ครั้งต่อไปเว้นอย่างน้อย 3 ชม.)
export function shouldNotifyView(q = {}, nowMs = Date.now(), gapH = 3) {
  const last = Date.parse(q.shareNotifiedAt || '')
  return !Number.isFinite(last) || nowMs - last >= gapH * 3600e3
}

const baht = n => '฿' + num(n).toLocaleString('en-US')
// ข้อความ LINE ถึงเซลส์เมื่อลูกค้าเปิดใบเสนอ
export function quoteViewedText(q = {}, views = 1, today = '') {
  const who = clean(q.customerName, 60) || 'ลูกค้า'
  const car = clean(q.vehicleLabel, 60) || 'รถ'
  return [`👀 ${who} เปิดดูใบเสนอราคา ${car} อยู่ตอนนี้${views > 1 ? ` (ครั้งที่ ${views})` : ''}`,
    `ราคาสุทธิ ${baht(q.finalPrice)}${num(q.monthlyPayment) > 0 ? ` · ผ่อน ${baht(q.monthlyPayment)}/เดือน` : ''}`,
    quoteDateWarn(q, today),
    q.phone ? `📞 โทรตามตอนนี้เลย กำลังสนใจ: ${q.phone}` : '💬 ทักตามตอนนี้เลย กำลังสนใจ'].filter(Boolean).join('\n')
}
// (v1.0.2567) ลูกค้าเปิดใบที่ราคาหมดอายุ / โปรใกล้หมด → บอกเซลส์ก่อนโทร (ไม่ต้องเปิดแอปดู)
export function quoteDateWarn(q = {}, today = '') {
  if (!today) return ''
  const vt = quoteValidThru(q)
  if (vt.date && vt.date < today) return `⚠️ ราคาในใบนี้หมดอายุแล้ว (${dmy(vt.date)}) — กด ⏳ ต่ออายุ หรือออกใบใหม่ก่อนคุยราคา`
  const until = String(q.promoUntil || '').slice(0, 10)
  if (until && until >= today) {
    const left = Math.round((Date.parse(until + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 864e5)
    if (left <= 3) return `🔥 โปรในใบนี้หมด ${dmy(until)}${left === 0 ? ' (วันนี้)' : ` (อีก ${left} วัน)`} — บอกลูกค้าด้วย`
  }
  return ''
}
// ข้อความ LINE ถึงเซลส์เมื่อลูกค้ากดปุ่มตอบ
export function quoteReplyText(q = {}, act = '', plan = null, ask = '') {
  const r = SHARE_REPLIES[act]
  if (!r) return ''
  const who = clean(q.customerName, 60) || 'ลูกค้า'
  const car = clean(q.vehicleLabel, 60) || 'รถ'
  if (act === 'plan' && plan) return [`🙋 ${who} ลองปรับค่างวดในใบเสนอราคา ${car}: ดาวน์ ${baht(plan.down)} · ${plan.term} งวด ≈ ${baht(plan.monthly)}/เดือน`,
    '💡 ปรับใบเสนอตามนี้แล้วส่งลิงก์ใหม่ / เช็กดอกเบี้ยงวดนี้กับไฟแนนซ์', q.phone ? `📞 ${q.phone}` : ''].filter(Boolean).join('\n')
  if (act === 'ask' && ask) return [`❓ ${who} ถามเรื่องใบเสนอราคา ${car}:`, `💬 "${clean(ask, 200)}"`, q.phone ? `📞 ตอบลูกค้าเลย: ${q.phone}` : '💬 ตอบลูกค้าทางแชท'].join('\n')
  return [`🙋 ${who} กด "${r.say}" ในใบเสนอราคา ${car}`,
    act === 'renew' ? `💡 ราคาในใบหมดอายุแล้ว — ต่ออายุหรือออกใบใหม่ตามโปรล่าสุด แล้วส่งลิงก์ใหม่${q.phone ? ` · 📞 ${q.phone}` : ''}` :
    act === 'think' ? '💡 ถามว่าติดเรื่องอะไร ราคา ค่างวด หรือรอคุยกับครอบครัว' : q.phone ? `📞 โทรกลับเลย: ${q.phone}` : '💬 ทักกลับเลย'].join('\n')
}

// ป้ายในแอป: ลูกค้าเปิดดูแล้วกี่ครั้ง / กดอะไรไว้
export function quoteViewBadge(q = {}) {
  const n = num(q.shareViews)
  const r = q.shareReply?.act && SHARE_REPLIES[q.shareReply.act]
  if (!n && !r) return ''
  const at = String(q.shareLastViewAt || '')
  const when = at ? (() => { const d = new Date(Date.parse(at) + 7 * 3600e3); return Number.isFinite(d.getTime()) ? ` · ล่าสุด ${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}` : '' })() : ''
  const pl = q.shareReply?.act === 'plan' && q.shareReply.term ? ` (ดาวน์ ${baht(q.shareReply.down)} · ${q.shareReply.term} งวด ≈ ${baht(q.shareReply.monthly)}/ด.)` : ''
  const ask = q.shareReply?.act === 'ask' && q.shareReply.text ? `❓ ลูกค้าถาม: "${clean(q.shareReply.text, 120)}"` : '' // (v1.0.2604)
  return [n ? `👀 ลูกค้าเปิดดู ${n} ครั้ง${when}` : '', ask || (r ? `🙋 ลูกค้ากด "${r.say}"${pl}` : '')].filter(Boolean).join(' · ')
}

// ข้อความส่งลูกค้าพร้อมลิงก์
export function quoteShareMessage(q = {}, url = '') {
  const first = greetFirst(q.customerName)
  const car = clean(q.vehicleLabel, 60) || 'รถ'
  return `${first ? `คุณ${first}` : 'สวัสดี'}ค่ะ/ครับ ใบเสนอราคา ${car} เปิดดูรายละเอียดได้ที่ลิงก์นี้เลย\n${url}\nสนใจจองหรือนัดดูรถ กดปุ่มในหน้าใบเสนอได้เลยค่ะ/ครับ`
}

// (v1.0.2545) ใบเสนอที่ลูกค้าเพิ่งเปิดดู (36 ชม.) หรือกดปุ่มตอบ (3 วัน) และยังไม่จอง/ไม่ปฏิเสธ → ต้องโทรตอนนี้
// คืน [{ q, name, car, views, at, act }] เรียง: กดปุ่มก่อน (ยกเว้น "ขอคิดดูก่อน") แล้วค่อยเปิดล่าสุด
export function viewedQuotesToChase(quotes = [], nowMs = Date.now(), { hours = 36, replyDays = 3 } = {}) {
  const out = []
  for (const q of quotes || []) {
    if (!q || q.deleted || q.bookingId || !['draft', 'sent', 'accepted', undefined, ''].includes(q.status)) continue
    const v = Date.parse(q.shareLastViewAt || ''), r = Date.parse(q.shareReply?.at || '')
    const act = Number.isFinite(r) && nowMs - r <= replyDays * 864e5 && SHARE_REPLIES[q.shareReply.act] ? q.shareReply.act : ''
    const seen = Number.isFinite(v) && nowMs - v <= hours * 3600e3
    if (!act && !seen) continue
    out.push({ q, name: clean(q.customerName, 60) || 'ลูกค้า', car: clean(q.vehicleLabel, 60), views: num(q.shareViews), at: Math.max(Number.isFinite(v) ? v : 0, act ? r : 0), act, ...(act === 'ask' && q.shareReply.text ? { ask: clean(q.shareReply.text, 120) } : {}) })
  }
  const rank = x => (x.act && x.act !== 'think' ? 2 : x.act ? 1 : 0)
  return out.sort((a, b) => rank(b) - rank(a) || b.at - a.at)
}
// บรรทัดสั้นต่อราย (LINE 09:00 / LAMI)
export function viewedQuoteLine(x) {
  const r = x.act && SHARE_REPLIES[x.act]
  return `${x.name}${x.car ? ` (${x.car})` : ''} · ${x.ask ? `❓ ถาม "${x.ask}"` : r ? `กด "${r.say}"` : `เปิดดู ${x.views || 1} ครั้ง`}`
}

// (v1.0.2546) LINE/LAMI: "ลิงก์ใบเสนอ วิภา" / "ส่งลิงก์ใบเสนอราคา 0812345678" → { q }
export function parseQuoteLinkCmd(t = '') {
  const m = String(t).trim().match(/^(?:ส่ง|ขอ)?\s*(?:ลิงก์|ลิงค์|ลิ้งก์|ลิ้งค์|ลิ้ง|link)\s*ใบ\s*เสนอ(?:\s*ราคา)?\s*(?:ให้|ของ)?\s*(?:คุณ\s*)?(.{2,40})$/i)
  return m ? { q: m[1].trim() } : null
}
// "ใครเปิดใบเสนอ(บ้าง)" / "ลูกค้าเปิดดูใบเสนอราคาไหม" / "ใครกดอยากจอง"
export function isQuoteViewsQuestion(t = '') {
  const s = String(t).replace(/\s+/g, '')
  return /^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ใคร)?)(?:เปิด(?:ดู|อ่าน)?(?:ลิงก์|ลิงค์)?ใบเสนอ(?:ราคา)?|กด(?:อยากจอง|จอง|นัด|ให้โทรกลับ)|ถาม(?:อะไร)?(?:มา)?(?:ใน)?(?:ใบเสนอ(?:ราคา)?)?)(?:แล้ว)?(?:วันนี้|เมื่อวาน|ล่าสุด)?(?:บ้าง|ไหม|มั้ย|หรือยัง)?\??$/.test(s)
    || /^ใบเสนอ(?:ราคา)?(?:ที่)?ลูกค้า(?:เปิด|อ่าน|กด)(?:ดู|อ่าน)?(?:แล้ว)?(?:แต่)?ยังไม่(?:ได้)?(?:ตอบ|จอง|ตัดสินใจ|ตอบกลับ)(?:บ้าง|มีใคร)?\??$/.test(s) // (v1.0.3117)
}

// (v1.0.2963) "ใครยังไม่เปิดใบเสนอ" → ส่งลิงก์ไปแล้วแต่ลูกค้ายังไม่กดดู (30 วัน · ยังไม่จอง/ไม่ปฏิเสธ) เก่าสุดก่อน
export function isQuoteUnseenQuestion(t = '') {
  return /^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ใคร|ที่)?)(?:ที่)?ยังไม่(?:ได้)?(?:เปิด(?:ดู|อ่าน)?|อ่าน|กดดู|ดู)(?:ลิงก์|ลิงค์)?ใบเสนอ(?:ราคา)?(?:เลย|บ้าง|ไหม|มั้ย|กี่คน)*[?？]?$/.test(String(t).replace(/\s+/g, ''))
}
export function unseenQuotes(quotes = [], nowMs = Date.now(), days = 30) {
  return (quotes || []).filter(q => q && !q.deleted && !q.bookingId && ['draft', 'sent', undefined, ''].includes(q.status) && !num(q.shareViews) && !q.shareReply?.at)
    .map(q => ({ q, at: Date.parse(q.shareAt || '') })).filter(x => Number.isFinite(x.at) && nowMs - x.at <= days * 864e5).sort((a, b) => a.at - b.at)
}
export function unseenQuotesText(quotes, nowMs = Date.now(), { who = false } = {}) {
  const list = unseenQuotes(quotes, nowMs)
  if (!list.length) return '✅ ไม่มีใบเสนอที่ส่งลิงก์ไปแล้วลูกค้ายังไม่เปิด (30 วัน)\nℹ️ นับเฉพาะใบที่ส่งเป็นลิงก์ — ใบที่ส่งเป็นรูปหรือ PDF ระบบไม่รู้ว่าเปิดแล้วหรือยัง'
  const ago = at => { const d = Math.floor((nowMs - at) / 864e5); return d ? `ส่งลิงก์ ${d} วันแล้ว` : 'ส่งลิงก์วันนี้' }
  return [`📭 ส่งลิงก์ใบเสนอแล้ว ลูกค้ายังไม่เปิด ${list.length} ราย — ลองโทรหรือส่งให้ใหม่`,
    ...list.slice(0, 12).map((x, i) => `${i + 1}. ${clean(x.q.customerName, 60) || 'ลูกค้า'}${x.q.vehicleLabel ? ` (${clean(x.q.vehicleLabel, 60)})` : ''} · ${ago(x.at)}${who && x.q.salesperson ? ` · 👤 ${x.q.salesperson}` : ''}${x.q.phone ? ` · 📞 ${x.q.phone}` : ''}`),
    list.length > 12 ? `…และอีก ${list.length - 12} ราย` : ''].filter(Boolean).join('\n')
}

// (v1.0.2550) สรุปสัปดาห์ (จันทร์เช้า): ลิงก์ใบเสนอที่ส่งใน 7 วัน เปิดกี่ % กดอะไรบ้าง · ไม่มีการส่งลิงก์ = null
export function quoteLinkWeekLine(quotes = [], nowMs = Date.now(), days = 7) {
  const from = nowMs - days * 864e5
  const sent = (quotes || []).filter(q => q && !q.deleted && Date.parse(q.shareAt || '') >= from)
  if (!sent.length) return null
  const opened = sent.filter(q => Number(q.shareViews) > 0).length
  const cnt = {}
  sent.forEach(q => { const a = q.shareReply?.act; if (SHARE_REPLIES[a]) cnt[a] = (cnt[a] || 0) + 1 })
  const said = Object.keys(SHARE_REPLIES).filter(k => cnt[k]).map(k => `${SHARE_REPLIES[k].say} ${cnt[k]}`).join(' · ')
  const booked = sent.filter(q => q.bookingId || q.status === 'accepted').length
  return `🔗 ลิงก์ใบเสนอ 7 วัน: ส่ง ${sent.length} ใบ · ลูกค้าเปิดดู ${opened} (${Math.round(opened / sent.length * 100)}%)${said ? ` · กด ${said}` : ''}${booked ? ` · ตกลง/จองแล้ว ${booked}` : ''}`
}

// (v1.0.2560) ข้อความทักลูกค้าที่เปิดดู/กดตอบใบเสนอ — เซลส์กดคัดลอกแล้ววางใน LINE ลูกค้า (ไม่ส่งเอง)
const dmy = s => { const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[3]}/${m[2]}/${Number(m[1]) + 543}` : "" } // พ.ศ. เหมือนหน้าลิงก์/LINE
export function viewedFollowText(q = {}, today = '') {
  const first = greetFirst(q.customerName)
  const hi = first ? `คุณ${first}ค่ะ/ครับ` : 'สวัสดีค่ะ/ครับ'
  const car = clean(q.vehicleLabel, 60) || 'รถ'
  const act = q.shareReply?.act && SHARE_REPLIES[q.shareReply.act] ? q.shareReply.act : ''
  const until = String(q.promoUntil || '').slice(0, 10)
  const promo = until && (!today || until >= today) ? `โปรในใบเสนอนี้ถึง ${dmy(until)} นะคะ/ครับ` : ''
  const when = q.shareReply?.date ? `${dmy(q.shareReply.date)}${q.shareReply.time ? ` ${q.shareReply.time} น.` : ''}` : ''
  const body = {
    book: `ขอบคุณที่สนใจจอง ${car} นะคะ/ครับ สะดวกให้โทรคุยรายละเอียดการจองช่วงไหนดีคะ/ครับ`,
    visit: `รับนัดดูรถ/ทดลองขับ ${car}${when ? ` วันที่ ${when}` : ''} แล้วนะคะ/ครับ จะเตรียมรถไว้รอเลย ถ้าเปลี่ยนเวลาทักมาได้ค่ะ/ครับ`,
    call: `ได้รับเรื่องให้โทรกลับเรื่อง ${car} แล้วค่ะ/ครับ สะดวกรับสายช่วงไหนดีคะ/ครับ`,
    think: `ไม่เป็นไรเลยค่ะ/ครับ ถ้าติดตรงไหน ราคา ค่างวด หรืออยากลองขับก่อน ทักมาได้ตลอดนะคะ/ครับ`,
    renew: `ได้รับเรื่องแล้วค่ะ/ครับ เดี๋ยวเช็กราคาและโปรล่าสุดของ ${car} แล้วส่งใบเสนอใหม่ให้นะคะ/ครับ`,
    plan: `ได้รับดาวน์/งวดที่อยากได้แล้วค่ะ/ครับ เดี๋ยวทำใบเสนอ ${car} ใหม่ตามนี้ส่งให้นะคะ/ครับ`,
  }[act] || `เห็นใบเสนอราคา ${car} แล้วใช่ไหมคะ/ครับ อยากให้ปรับตรงไหน ดาวน์ ค่างวด หรือของแถม บอกได้เลยค่ะ/ครับ`
  const vt = quoteValidThru(q)
  if (today && vt.date && vt.date < today && !act) return [hi, `เห็นเปิดดูใบเสนอราคา ${car} อยู่ ราคาในใบเดิมหมดอายุไปแล้ว เดี๋ยวเช็กราคาและโปรล่าสุดส่งให้ใหม่นะคะ/ครับ`].join('\n')
  return [hi, body, act === 'plan' || act === 'visit' ? '' : promo].filter(Boolean).join('\n')
}

// (v1.0.2562) ลูกค้าลังเลหลายรุ่น: ใบเสนอที่ยังเปิดอยู่ของลูกค้าคนเดียวกัน (รหัสลูกค้า/เบอร์ 9 หลัก) ภายใน 45 วัน
// → ตารางเทียบในหน้าลิงก์ · ส่งออกเฉพาะรุ่น/ราคาสุทธิ/ดาวน์/ค่างวด (ไม่มีข้อมูลภายใน) · สูงสุด 3 ใบ
const ph9 = v => String(v || '').replace(/\D/g, '').slice(-9)
export function compareQuotes(q = {}, others = [], today = '') {
  if (!q || !q.id) return []
  const p9 = ph9(q.phone)
  const since = today ? new Date(Date.parse(today + 'T00:00:00Z') - 45 * 864e5).toISOString().slice(0, 10) : ''
  const seen = new Set()
  const out = []
  const rows = (others || []).filter(o => o && o.id && o.id !== q.id && !o.deleted && !o.bookingId && !['rejected', 'cancelled'].includes(o.status) &&
    ((q.customerId && o.customerId === q.customerId) || (p9.length === 9 && ph9(o.phone) === p9)) &&
    (!since || String(o.createdDate || '').slice(0, 10) >= since))
    .sort((a, b) => String(b.createdDate || '').localeCompare(String(a.createdDate || '')))
  for (const o of rows) {
    const pq = publicQuote(o, { today })
    if (!pq.total) continue
    const key = pq.car + '|' + pq.total + '|' + (pq.monthly || 0)
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ car: pq.car, color: pq.color, total: pq.total, ...(pq.monthly ? { down: pq.down, monthly: pq.monthly, term: pq.term } : {}), expired: pq.expired, ...(validShareToken(o.shareToken) ? { link: quoteShareUrl(o.shareToken) } : {}) })
    if (out.length >= 3) break
  }
  return out
}

// (v1.0.2577) ส่งลิงก์แล้วปิดได้มากกว่าไหม: ใบเสนอที่ออกใน 30 วัน (ไม่นับฉบับร่าง/ยกเลิก) แยก "ส่งลิงก์" vs "ไม่ส่ง"
// ปิด = จอง/ตกลง (bookingId หรือ accepted — ควร markBooked ก่อน) · ต้องมีอย่างน้อยกลุ่มละ 5 ใบ ไม่งั้น null
export function quoteLinkLift(quotes = [], today = '', { days = 30, min = 5 } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null
  const from = new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10)
  const rows = (quotes || []).filter(q => q && !q.deleted && q.status !== 'draft' && q.status !== 'cancelled' && String(q.createdDate || '').slice(0, 10) >= from)
  const won = q => !!q.bookingId || q.status === 'accepted'
  const a = rows.filter(q => q.shareAt || q.shareToken), b = rows.filter(q => !(q.shareAt || q.shareToken))
  if (a.length < min || b.length < min) return null
  const pa = Math.round(a.filter(won).length / a.length * 100), pb = Math.round(b.filter(won).length / b.length * 100)
  return { withLink: { n: a.length, pct: pa }, without: { n: b.length, pct: pb }, text: `📈 ${days} วัน: ใบที่ส่งลิงก์ ปิดได้ ${pa}% (${a.length} ใบ) · ไม่ส่งลิงก์ ${pb}% (${b.length} ใบ)${pa > pb ? ' — ส่งลิงก์ทุกใบได้ผลกว่า' : ''}` }
}

// (v1.0.2609) หน้าใบเสนอ: รถรุ่น/สีนี้มีพร้อมส่งไหม (หลังหักลูกค้าที่จองรอไว้แล้ว) — ไม่บอกจำนวน ไม่บอก "หมด"
// rows = orderNeeds({ bookings, vehicles, orders }) · คืน { text } หรือ null
export function quoteStock(q = {}, rows = []) {
  const rec = { brand: q.brand, model: String(q.model || '').replace(/\s*\(\d{4}\)\s*$/, '') }
  const list = stockForModel(rows, rec)
  if (!list.length) return null
  const want = String(q.color || '').trim()
  if (want) {
    const hit = list.filter(r => colorMatch(r.color, want))
    if (hit.some(r => r.free > 0)) return { text: `✅ มีรถพร้อมส่ง สี${want.replace(/^สี/, '')}`, ready: true }
    const other = list.filter(r => r.free > 0 && !colorMatch(r.color, want) && r.color !== 'ไม่ระบุสี').map(r => r.color.replace(/^สี/, '')).slice(0, 3)
    if (hit.some(r => r.coming > 0)) return { text: `🚢 รถสี${want.replace(/^สี/, '')}กำลังมา${other.length ? ` · สีที่พร้อมส่งตอนนี้: ${other.join(', ')}` : ''}`, ready: false }
    return other.length ? { text: `✅ สีที่พร้อมส่งตอนนี้: ${other.join(', ')}`, ready: true } : null
  }
  const free = list.filter(r => r.free > 0 && r.color !== 'ไม่ระบุสี').map(r => r.color.replace(/^สี/, '')).slice(0, 4)
  if (free.length) return { text: `✅ มีรถพร้อมส่ง สี${free.join(', ')}`, ready: true }
  return list.some(r => r.free > 0) ? { text: '✅ มีรถพร้อมส่ง', ready: true } : null
}

// (v1.0.2615) ส่งลิงก์ใบเสนอกี่ใบ ตามเซลส์ (ใบที่ออก 7 วันล่าสุด ไม่นับร่าง/ยกเลิก) — ให้เจ้าของเห็นว่าใครยังไม่ใช้
export function quoteLinkBySeller(quotes = [], today = '', days = 7) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return null
  const from = new Date(Date.parse(today + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10)
  const by = new Map()
  for (const q of quotes || []) {
    if (!q || q.deleted || q.status === 'draft' || q.status === 'cancelled' || String(q.createdDate || '').slice(0, 10) < from) continue
    const n = String(q.salesperson || '').trim(); if (!n) continue
    const x = by.get(n) || { name: n, n: 0, link: 0 }
    x.n++; if (q.shareAt || q.shareToken) x.link++
    by.set(n, x)
  }
  const list = [...by.values()].sort((a, b) => a.link / a.n - b.link / b.n || b.n - a.n)
  if (list.length < 2) return null
  return `🔗 ส่งลิงก์ใบเสนอ ${days} วัน ตามเซลส์: ${list.slice(0, 6).map(x => `${x.name.split(/\s+/)[0]} ${x.link}/${x.n}${x.link === 0 ? ' ⚠️' : ''}`).join(' · ')}`
}

// (v1.0.2635) หน้าใบเสนอแบบผ่อน: "ถ้าผ่อน ต้องเตรียมเอกสารอะไรบ้าง" ตามอาชีพ (ลูกค้าเตรียมไว้ก่อน มาจองแล้วยื่นได้ทันที)
// occ = อาชีพในแฟ้มลูกค้า (ไม่รู้ = '') · lists = ทุกอาชีพ ให้ลูกค้าแตะเลือกเอง · ไม่ส่งชื่อ/เบอร์/อะไรส่วนตัว
export function quoteDocsInfo(q = {}, customer = null) {
  if (!(Number(q.monthlyPayment) > 0 && Number(q.term) > 0) || q.bookingId || q.status === 'accepted') return null
  const occs = Object.keys(OCC_DOCS)
  const lists = Object.fromEntries(occs.map(o => [o, docsFor(o)]))
  const occ = occs.includes(customer?.occupation) ? customer.occupation : ''
  return { occ, lists }
}
