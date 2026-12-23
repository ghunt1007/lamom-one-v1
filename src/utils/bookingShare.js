// (v1.0.2551) ลิงก์ "ติดตามรถของคุณ" — ลูกค้าเปิดดูความคืบหน้ารถที่จองเองได้ (public/track.html) ไม่ต้องโทรถาม
// ฟังก์ชันล้วน ใช้ทั้งแอปและ worker (workers/quoteShare.js) · ส่งออกเฉพาะที่ลูกค้าควรเห็น (ไม่มีเบอร์/ราคา/ยอดไฟแนนซ์/โน้ตภายใน)
import { bookingJourney } from './bookingJourney.js'
import { isCancelled } from './bookingStatus.js'
import { greetFirst } from '../../workers/greetName.js'
import { PUBLIC_ORIGIN } from './publicLinks.js'
import { pickFinApp, docsProgress } from './finDocList.js'

export const bookingTrackUrl = (token, origin = PUBLIC_ORIGIN) => `${origin}/track.html?t=${encodeURIComponent(token)}`

// ชื่อขั้นภาษาลูกค้า (ในแอปใช้ศัพท์ภายใน เช่น Allocate / ตัดตัวเลข)
const STEP_LABEL = { 'จอง': 'จองรถ', 'ยื่นไฟแนนซ์': 'ยื่นขอสินเชื่อ', 'อนุมัติ': 'ไฟแนนซ์อนุมัติ', 'เซ็นสัญญา': 'เซ็นสัญญาไฟแนนซ์', 'Allocate': 'จัดสรรรถให้แล้ว', 'ตัดตัวเลข': 'จดทะเบียน', 'ส่งมอบ': 'รับรถ' }
// ตอนนี้อยู่ตรงไหน (ตามสถานะใน Sheet)
const NOW_TEXT = {
  'จัดไฟแนนซ์ก่อนจอง': 'กำลังเตรียมเอกสารขอสินเชื่อ',
  'ผ่านไฟแนนซ์รอจอง': 'ไฟแนนซ์อนุมัติแล้ว รอยืนยันการจอง',
  'ยอดจองคงค้าง': 'ได้รับการจองแล้ว กำลังดำเนินการ',
  'รอผลไฟแนนซ์': 'ส่งเอกสารให้ไฟแนนซ์แล้ว รอผลอนุมัติ',
  'ผ่านไฟแนนซ์รอเบิก': 'ไฟแนนซ์อนุมัติแล้ว กำลังเบิกรถ',
  'ซื้อสดรอเบิกรถ': 'กำลังเบิกรถให้',
  'รอรถ': 'รอรถเข้าโชว์รูม',
  'ได้รถแล้วรอสั่งแต่ง': 'รถมาถึงแล้ว กำลังตกแต่งและติดอุปกรณ์',
  'รอส่งมอบ': 'รถมาถึงแล้ว กำลังเตรียมรถให้พร้อมส่งมอบ',
  'ตัดตัวเลขรอส่งมอบ': 'จดทะเบียนเรียบร้อย พร้อมส่งมอบ',
  'ส่งมอบแล้ว': 'ส่งมอบรถแล้ว ขอบคุณที่ไว้วางใจค่ะ/ครับ',
}
const clean = (s, n = 80) => String(s == null ? '' : s).replace(/[<>\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
const ymd = v => { const s = String(v || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '' }

export const bookingShareClosed = b => !b || !!b.deleted || isCancelled(b)

// (v1.0.2564) หลังรับรถ: ป้ายทะเบียนถึงไหนแล้ว (คำถามอันดับ 1 หลังส่งมอบ) — จากคอลัมน์งานหลังส่งมอบ (deliveryPrep AFTER_STEPS)
// ไม่ส่งเลขทะเบียนออกไป · ยังไม่ส่งมอบ = null
const yesV = v => { const t = String(v ?? '').trim().toUpperCase(); return t === 'Y' || t === 'YES' || t === '✓' || t === 'TRUE' }
const filledV = v => { const t = String(v ?? '').trim(); return !!t && t !== '-' && t !== '—' && t.toUpperCase() !== 'N' }
export function plateStatus(b = {}) {
  if (!b || b.status !== 'ส่งมอบแล้ว') return null
  const on = ymd(b.actualDeliveryDate) || ymd(b.deliveryDate)
  if (yesV(b.whitePlateReceived)) return { text: 'รับป้ายทะเบียนแล้ว', done: true }
  if (yesV(b.customerNotified) || filledV(b.whitePlate)) return { text: 'ป้ายทะเบียนพร้อมให้รับแล้ว — โทรนัดรับที่โชว์รูมได้เลย', ready: true }
  const by = on ? new Date(Date.parse(on + 'T00:00:00Z') + 45 * 864e5).toISOString().slice(0, 10) : ''
  return { text: filledV(b.registration) ? 'จดทะเบียนแล้ว รอป้ายทะเบียนจากขนส่ง' : 'กำลังดำเนินการจดทะเบียน', ...(by ? { by } : {}) }
}

// (v1.0.2569) รถพร้อมแล้วแต่ยังไม่นัดวันรับ → ลูกค้าเลือกวันเวลาที่สะดวกจากหน้าติดตามได้ (เซลส์ยืนยันอีกที ไม่ตั้งวันส่งมอบเอง)
export const PICK_DELIVERY = ['ได้รถแล้วรอสั่งแต่ง', 'รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ']
export const canPickDelivery = b => !!b && PICK_DELIVERY.includes(b.status) && !ymd(b.deliveryDate)
export function deliveryWishText(b = {}, w = {}) {
  const who = clean(b.custName, 60) || 'ลูกค้า'
  const car = clean([b.brand, b.model].filter(Boolean).join(' '), 60) || 'รถ'
  const first = String(b.custName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)[0] || String(b.bookingNo || '')
  return [`📅 ${who} เลือกวันรับรถ ${car}: ${w.label || ''}`.trim(), `💡 เช็กรถ/เอกสาร/ไฟแนนซ์ แล้วโทรยืนยัน — ตกลงแล้วพิมพ์: ตกลงวันรับรถ ${first}`, (b.phone || b.custPhone) ? `📞 ${b.phone || b.custPhone}` : ''].filter(Boolean).join('\n')
}

/** ข้อมูลหน้า track.html — b = เอกสาร bookings · bookings = ใบจองทั้งร้าน (ใช้ตัดขั้นที่ร้านไม่เคยกรอก) */
export function publicBooking(b = {}, { shop = {}, bookings = [], docs = [] } = {}) {
  const j = bookingJourney(b, bookings.length ? bookings : [b]) || { steps: [], next: '' }
  const car = [b.brand && !String(b.model || '').toLowerCase().includes(String(b.brand).toLowerCase()) ? b.brand : '', b.model].filter(Boolean).join(' ')
  const delivered = b.status === 'ส่งมอบแล้ว'
  const when = ymd(b.deliveryDate)
  return {
    name: greetFirst(b.custName) || '',
    no: clean(b.bookingNo, 30),
    car: clean(car, 80) || 'รถยนต์', color: clean(b.colorOut || b.color, 30),
    now: NOW_TEXT[b.status] || 'ได้รับการจองแล้ว กำลังดำเนินการ',
    steps: j.steps.map(s => ({ label: STEP_LABEL[s.label] || s.label, date: s.date || '', done: !!s.done })),
    next: j.next ? (STEP_LABEL[j.next] || j.next) : '',
    delivery: !delivered && when ? when : '', ...(!delivered && when && /^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.deliveryTime || '')) ? { deliveryAt: String(b.deliveryTime) } : {}), deliveredOn: delivered ? (ymd(b.actualDeliveryDate) || when) : '',
    sales: clean(String(b.salesName || '').replace(/^คุณ\s*/, '').split(/\s+/)[0], 30),
    shop: clean(shop.name, 80), tel: /^0\d{8,9}$/.test(String(shop.tel || shop.phone || '')) ? String(shop.tel || shop.phone) : '',
    ...(docs.length ? { docs: docs.map(x => clean(x, 60)).slice(0, 12) } : {}),
    ...(delivered && plateStatus(b) ? { plate: plateStatus(b) } : {}),
    ...(!delivered && (when || canPickDelivery(b)) ? { bring: bringList(b) } : {}),
    ...(canRate(b) ? { rate: true } : {}), ...(delivered && Number(b.rated?.score) >= 1 ? { rated: Math.min(5, Math.round(Number(b.rated.score))) } : {}),
    ...(canPickDelivery(b) ? { pick: true, ...(b.deliveryWish?.date ? { wish: `${b.deliveryWish.date} ${b.deliveryWish.time || ''}`.trim() } : {}) } : {}),
  }
}

// (v1.0.2554) ช่วงรอไฟแนนซ์: เอกสารที่ลูกค้ายังต้องเตรียม (จากใบยื่นไฟแนนซ์ที่ยังรอผล) — ไม่ใช่ช่วงนั้น/ไม่มีใบ = []
export const DOC_STAGES = ['จัดไฟแนนซ์ก่อนจอง', 'ยอดจองคงค้าง', 'รอผลไฟแนนซ์']
export function trackDocsMissing(b = {}, apps = []) {
  if (!DOC_STAGES.includes(b.status)) return []
  const nm = String(b.custName || '').replace(/^(?:คุณ|นาย|นางสาว|นาง|น\.ส\.)\s*/, '').trim().split(/\s+/)
  const a = pickFinApp(apps, { id: b.customerId || '__none', firstName: nm[0], lastName: nm.slice(1).join(' '), phone: b.phone || b.custPhone || '' })
  if (!a || !['draft', 'submitted', 'pending'].includes(a.status)) return []
  return docsProgress(a.documents, a.occupation).missing
}

export function bookingShareMessage(b = {}, url = '') {
  const first = greetFirst(b.custName)
  const car = [b.brand && !String(b.model || '').toLowerCase().includes(String(b.brand).toLowerCase()) ? b.brand : '', b.model].filter(Boolean).join(' ') || 'รถ'
  return `${first ? `คุณ${first}` : 'สวัสดี'}ค่ะ/ครับ ติดตามความคืบหน้า ${car} ที่จองไว้ได้ตลอดที่ลิงก์นี้เลย (อัปเดตอัตโนมัติ)\n${url}`
}

// ลูกค้ากด "ขอให้โทรกลับ" ในหน้าติดตามรถ → ข้อความถึงเซลส์
export function trackCallText(b = {}) {
  const who = clean(b.custName, 60) || 'ลูกค้า'
  const ph = String(b.phone || b.custPhone || '').trim()
  return `📦 ${who} (ใบจอง ${clean(b.bookingNo, 30) || '-'} ${clean(b.model, 40)}) กด "ขอให้โทรกลับ" ในหน้าติดตามรถ — สถานะตอนนี้: ${clean(b.status, 40) || '-'}\n${ph ? `📞 โทรกลับเลย: ${ph}` : '💬 ทักกลับเลย'}`
}

// (v1.0.2553) LINE: "ลิงก์ติดตามรถ วิภา" / "ลิงก์ติดตาม BK-1028" / "ลิงก์สถานะรถ 0812345678" → { q }
export function parseTrackLinkCmd(t = '') {
  const m = String(t).trim().match(/^(?:ส่ง|ขอ)?\s*(?:ลิงก์|ลิงค์|ลิ้งก์|ลิ้งค์|ลิ้ง|link)\s*(?:ติดตาม(?:รถ)?|สถานะ(?:รถ)?|ตามรถ)\s*(?:ให้|ของ)?\s*(?:คุณ\s*)?(.{2,40})$/i)
  return m ? { q: m[1].trim() } : null
}
// ใบจองที่ตรงกับเลขใบจอง / เบอร์ (9 หลักท้าย) / ชื่อ — ไม่รวมใบถอนจอง/ลบ · ใหม่ก่อน
export function pickBookingsForTrack(rows = [], q = '') {
  const k = x => String(x || '').replace(/[\s-]/g, '').toLowerCase()
  const qk = k(q), qd = String(q).replace(/\D/g, '')
  const hits = (rows || []).filter(b => b && !bookingShareClosed(b))
    .filter(b => (qk.length >= 3 && k(b.bookingNo) === qk) || (qd.length >= 9 && String(b.phone || b.custPhone || '').replace(/\D/g, '').endsWith(qd.slice(-9))) || (qk.length >= 2 && !/^\d+$/.test(qk) && k(b.custName).includes(qk)))
    .sort((a, b) => String(b.bookingDate || '').localeCompare(String(a.bookingDate || '')))
  const full = hits.filter(b => k(String(b.custName || '').trim().replace(/^(?:นางสาว|น\.ส\.|นาย|นาง|คุณ|mr\.?|mrs\.?|ms\.?)\s*/i, '')) === qk) // (v1.0.2928) พิมพ์ชื่อเต็ม = คนนั้น
  if (full.length) return full
  // (v1.0.2877) "วิภา" เจอทั้งวิภาและวิภาดา → เอาคนที่ชื่อต้นตรงเป๊ะก่อน (ข้อความแสดงชื่อเต็มทุกครั้ง)
  const exact = hits.filter(b => k(String(b.custName || '').trim().replace(/^(?:นางสาว|น\.ส\.|นาย|นาง|คุณ|mr\.?|mrs\.?|ms\.?)\s*/i, '').split(/\s+/)[0]) === qk)
  return exact.length ? exact : hits
}

/** (v1.0.2928) ชื่อในใบจองไม่ตรงกับที่พิมพ์ (จองในชื่อแฟน/สะกดต่าง) → หาจากลูกค้าที่ชื่อตรง แล้วโยงด้วยรหัสลูกค้าหรือเบอร์ · ต้องเจอลูกค้าคนเดียวเท่านั้น */
export function bookingsViaCustomer(rows = [], customers = [], q = '') {
  const k = x => String(x || '').replace(/[\s-]/g, '').toLowerCase(), qk = k(q), tel = v => String(v || '').replace(/\D/g, '').slice(-9)
  if (qk.length < 2 || /^\d+$/.test(qk)) return []
  const list = (customers || []).filter(c => c && !c.deleted && [c.firstName, `${c.firstName || ''}${c.lastName || ''}`, c.nickname].some(x => k(x) === qk))
  if (list.length !== 1) return []
  const c = list[0], t = tel(c.phone)
  return (rows || []).filter(b => b && !b.deleted && !bookingShareClosed(b) && (b.customerId ? b.customerId === c.id : t.length === 9 && tel(b.phone || b.custPhone) === t))
    .sort((a, b) => String(b.bookingDate || '').localeCompare(String(a.bookingDate || '')))
}

// (v1.0.2572) LINE เซลส์: "ตกลงวันรับรถ วิภา" / "ยืนยันวันรับรถ BK-1028" → ใช้วันที่ลูกค้าเลือกเป็นวันส่งมอบ
export function parseWishOkCmd(t = '') {
  const m = String(t).trim().match(/^(?:ตกลง|ยืนยัน|คอนเฟิร์ม)\s*วัน\s*รับ\s*รถ\s*(?:ของ|ให้)?\s*(?:คุณ\s*)?(.{2,40})$/)
  return m ? { q: m[1].trim() } : null
}

// (v1.0.2588) หลังรับรถ: ลูกค้าให้คะแนนการบริการในหน้าติดตามรถ (1–5 ดาว + ความเห็นสั้นๆ) → เก็บลง csat + แจ้งเซลส์
// ให้คะแนนได้ครั้งเดียว ภายใน 90 วันหลังรับรถ
export function canRate(b = {}) {
  if (b.status !== 'ส่งมอบแล้ว' || Number(b.rated?.score) >= 1) return false
  const on = ymd(b.actualDeliveryDate) || ymd(b.deliveryDate)
  if (!on) return true
  const days = (Date.now() - Date.parse(on + 'T00:00:00+07:00')) / 864e5
  return !(days > 90)
}
export function cleanRating(score, comment) {
  const n = Number(score)
  if (!Number.isInteger(n) || n < 1 || n > 5) return null
  return { score: n, comment: clean(comment, 200) }
}
export function ratingText(b = {}, r = {}) {
  const who = clean(b.custName, 60) || 'ลูกค้า'
  const stars = '⭐'.repeat(r.score) + '☆'.repeat(5 - r.score)
  const ph = String(b.phone || b.custPhone || '').trim()
  const low = r.score <= 3
  return `${low ? '⚠️' : '🌟'} ${who} (${clean(b.model, 40) || 'รถ'} ใบจอง ${clean(b.bookingNo, 30) || '-'}) ให้คะแนนการบริการ ${stars} ${r.score}/5${r.comment ? `\n💬 "${r.comment}"` : ''}\n${low ? `💡 โทรถามว่าไม่พอใจเรื่องไหน แก้ให้ภายใน 24 ชม.${ph ? ` — 📞 ${ph}` : ''}` : '💡 ขอบคุณลูกค้า แล้วชวนรีวิว/แนะนำเพื่อน (ลิงก์แนะนำเพื่อนอยู่ในหน้าติดตามรถของลูกค้าแล้ว)'}`
}

// (v1.0.2591) สิ่งที่ลูกค้าต้องเตรียมมาวันรับรถ (มีวันนัด หรือรถพร้อมให้เลือกวัน) — ไม่บอกยอดเงิน ให้ถามเซลส์
export function bringList(b = {}) {
  const corp = /บริษัท|หจก|ห้างหุ้นส่วน|จำกัด/.test(String(b.custName || ''))
  const cash = /ซื้อสด|เงินสด/.test(`${b.financeCo || ''} ${b.status || ''}`) || (!String(b.financeCo || '').trim() && !(Number(b.financeAmount) > 0))
  return [
    corp ? '🏢 หนังสือรับรองบริษัท (ไม่เกิน 3 เดือน) + ตราประทับ + บัตรประชาชนกรรมการผู้มีอำนาจ' : '🪪 บัตรประชาชนตัวจริงของผู้ซื้อ (ชื่อตามใบจอง)',
    cash ? '💵 ยอดชำระส่วนที่เหลือ (โอน/แคชเชียร์เช็ค) — ถามยอดที่แน่นอนกับพนักงานขายก่อนวันรับรถ' : '💵 เงินดาวน์/ค่าใช้จ่ายส่วนที่ยังไม่ได้ชำระ (ถ้ามี) — ถามยอดกับพนักงานขายก่อนวันรับรถ',
    '🚗 ใบขับขี่ ถ้าจะขับรถกลับเอง',
    '⏱ เผื่อเวลาประมาณ 1–2 ชั่วโมง สำหรับตรวจรถ แนะนำการใช้งาน และเซ็นเอกสาร',
  ]
}

// (v1.0.2593) ข้อความยืนยันนัดรับรถ (เซลส์คัดลอกส่งลูกค้าที่ยังไม่ผูก LINE) — วัน พ.ศ. + สิ่งที่ต้องเตรียม + ลิงก์ติดตามรถ
export function deliveryConfirmText(b = {}) {
  const d = ymd(b.deliveryDate)
  const when = d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}` : ''
  const t = /^([01]\d|2[0-3]):[0-5]\d$/.test(String(b.deliveryTime || '')) ? ` เวลา ${b.deliveryTime} น.` : ''
  const car = [b.brand && !String(b.model || '').toLowerCase().includes(String(b.brand).toLowerCase()) ? b.brand : '', b.model].filter(Boolean).join(' ')
  const name = greetFirst(b.custName)
  const link = /^[A-Za-z0-9]{16,40}$/.test(String(b.shareToken || '')) ? bookingTrackUrl(b.shareToken) : ''
  return [
    `สวัสดีครับ${name ? 'คุณ' + name : ''} ขอยืนยันนัดรับรถ${car ? ' ' + clean(car, 60) : ''}${when ? ` วันที่ ${when}${t}` : ''} ที่โชว์รูมครับ 🚗`,
    '', 'สิ่งที่ต้องเตรียมมา:', ...bringList(b),
    ...(link ? ['', `📦 ดูความคืบหน้ารถของคุณ: ${link}`] : []),
    '', 'ถ้าต้องการเลื่อนวัน แจ้งได้เลยครับ',
  ].join('\n')
}

// (v1.0.2594) LINE: "ข้อความนัดรับรถ วิภา" / "ยืนยันนัดรับรถ BK-1028" → { q }
export function parseDeliveryMsgCmd(t = '') {
  const m = String(t).trim().match(/^(?:ส่ง)?\s*(?:ข้อความ\s*(?:ยืนยัน)?\s*นัด\s*รับรถ|ยืนยัน\s*นัด\s*รับรถ)\s*(?:ให้|ของ)?\s*(?:คุณ\s*)?(.{2,40})$/)
  return m ? { q: m[1].trim() } : null
}

// (v1.0.2877) "รถวิภามาถึงแล้ว" / "แจ้งวิภาว่ารถมาแล้ว" / "วิภา รถมาแล้ว" → { q } (ข้อความแจ้งลูกค้าว่ารถถึงแล้ว)
export function parseCarHereCmd(t = '') {
  const s = String(t).trim().replace(/\s+/g, ' ').replace(/\s*(?:ครับ|ค่ะ|คะ|(?<!มา|ถา|[ชธฒต])นะ)$/, '')
  if (s.length > 60 || /[?？]|ไหม|มั้ย|ใคร|กี่|บ้าง|หรือยัง|รึยัง|ยังไม่/.test(s)) return null
  const N = '(?:คุณ\\s*)?([^\\s\\dA-Za-z]{2,20}?|0\\d{8,9})', HERE = '(?:มา|มาถึง|ถึง|เข้า)(?:ร้าน|โชว์รูม|สาขา)?\\s*แล้ว'
  const m = s.match(new RegExp(`^(?:แจ้ง|บอก|ส่งข้อความ(?:แจ้ง|บอก)?)\\s*(?:ลูกค้า)?\\s*${N}\\s*(?:ว่า)?\\s*รถ(?:ที่จอง)?\\s*${HERE}$`)) || s.match(new RegExp(`^${N}\\s*รถ\\s*${HERE}$`)) || s.match(new RegExp(`^รถ\\s*(?:ของ)?\\s*${N}\\s*${HERE}$`))
  return m && !/^(?:ลูกค้า|รถ|ใหม่|จอง|ที่|คัน|ล็อต|สี|ขาว|ดำ|เทา|แดง|ฟ้า|เงิน|เขียว|ทดลอง|เดโม|สต็อก|ทั้ง|ทุก|เพิ่ง|มี|พร้อม|ลูก|เก่า|เทิร์น|ซ่อม|ป้าย|ขนส่ง)/.test(m[1]) ? { q: m[1] } : null
}
export function carHereText(b = {}) {
  const car = [b.brand && !String(b.model || '').toLowerCase().includes(String(b.brand).toLowerCase()) ? b.brand : '', b.model].filter(Boolean).join(' ')
  const name = greetFirst(b.custName), d = ymd(b.deliveryDate)
  const link = /^[A-Za-z0-9]{16,40}$/.test(String(b.shareToken || '')) ? bookingTrackUrl(b.shareToken) : ''
  return [
    `สวัสดีครับ${name ? 'คุณ' + name : ''} รถ${car ? ' ' + clean(car, 60) : ''} ที่จองไว้มาถึงโชว์รูมแล้วครับ 🎉`,
    d ? `นัดรับรถไว้วันที่ ${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543} ถ้าอยากเปลี่ยนวัน แจ้งได้เลยครับ` : 'สะดวกมารับรถวันไหน เวลาไหน แจ้งได้เลยครับ',
    '', 'สิ่งที่ต้องเตรียมมา:', ...bringList(b),
    ...(link ? ['', `📦 ดูความคืบหน้ารถของคุณ: ${link}`] : []),
  ].join('\n')
}

// (v1.0.2605) ลูกค้าพิมพ์คำถามในหน้าติดตามรถ → ข้อความถึงเซลส์
export function trackAskText(b = {}, text = '') {
  const who = clean(b.custName, 60) || 'ลูกค้า'
  const ph = String(b.phone || b.custPhone || '').trim()
  return `❓ ${who} (ใบจอง ${clean(b.bookingNo, 30) || '-'} ${clean(b.model, 40)}) ถามในหน้าติดตามรถ — สถานะตอนนี้: ${clean(b.status, 40) || '-'}\n💬 "${clean(text, 200)}"\n${ph ? `📞 ตอบลูกค้าเลย: ${ph}` : '💬 ตอบลูกค้าทางแชท'}`
}

// (v1.0.2610) หน้าติดตามรถ: รถจะมาเมื่อไหร่ (คิวจองก่อนได้ก่อน เหมือนบอทตอบ "รถมาเมื่อไหร่") — e = ผลของ etaForBookings สำหรับใบนี้
export function trackEta(e, today = '') {
  if (!e) return null
  if (e.kind === 'ready') return { text: '🚗 มีรถรุ่น/สีที่จองพร้อมแล้ว พนักงานขายจะติดต่อนัดวันรับรถเร็วๆ นี้', ready: true }
  const d = ymd(e.date)
  if ((e.kind === 'transit' || e.kind === 'order') && d && (!today || d >= today)) return { text: `🚚 คาดว่ารถจะถึงโชว์รูมประมาณ ${d.slice(8, 10)}/${d.slice(5, 7)}/${Number(d.slice(0, 4)) + 543}`, note: 'เป็นวันประมาณการ อาจเลื่อนได้เล็กน้อย' }
  return null
}
