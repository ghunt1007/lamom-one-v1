// (v1.0.1172) ลิงก์ที่ส่งให้ลูกค้าภายนอก ต้องชี้ไปเว็บจริงเสมอ
// เดิมบางหน้าสร้างลิงก์ไปโดเมน lamom.app ซึ่งไม่มีอยู่จริง (ลูกค้าเปิดแล้วเจอหน้าเปล่า)
// ใช้ origin ตายตัว เพราะในแอป Android location.origin เป็น https://localhost
export const PUBLIC_ORIGIN = 'https://lamom-one.pages.dev'

// origin ที่ใช้ทำลิงก์ให้คนภายนอก: เว็บจริงที่เปิดอยู่ (เช่นโดเมนของบริษัทในอนาคต) ถ้าเป็น https และไม่ใช่เครื่องตัวเอง
// ไม่งั้น (แอป Android = https://localhost, เครื่องนักพัฒนา, ตัวอย่าง PR) ใช้เว็บจริงเสมอ
export function publicOrigin(loc = typeof location !== 'undefined' ? location : null) {
  try {
    const host = String(loc?.hostname || '')
    if (loc?.protocol === 'https:' && host && host !== 'localhost' && !/^(127\.|\[::1\])/.test(host) && !/\.lamom-one\.pages\.dev$/.test(host)) return loc.origin
  } catch (e) {}
  return PUBLIC_ORIGIN
}

// ฟอร์มรับลีดสาธารณะ (public/lead.html) — ref = รหัสผู้แนะนำ, model = เติมรุ่นที่สนใจให้ก่อน
export function leadFormUrl({ ref = '', model = '', account = '', event = '', seller = '' } = {}) {
  const q = new URLSearchParams()
  if (seller) q.set('s', String(seller))
  if (event) q.set('ev', String(event))
  if (ref) q.set('ref', String(ref))
  if (model) q.set('m', String(model).slice(0, 80))
  if (account) q.set('a', String(account))
  const s = q.toString()
  return `${PUBLIC_ORIGIN}/lead.html${s ? '?' + s : ''}`
}

// (v1.0.3310) ฟอร์มที่ร้านสร้างเอง · seller = รหัสผู้ใช้ของเซลส์ที่ส่งลิงก์
export const publicFormUrl = (id, seller = '') => `${PUBLIC_ORIGIN}/form.html?id=${encodeURIComponent(id)}${seller ? '&s=' + encodeURIComponent(seller) : ''}`

export const referralUrl = code => leadFormUrl({ ref: code })

// รหัสผู้แนะนำใหม่: ตัวอักษรอังกฤษ/ตัวเลขล้วน (พิมพ์/สแกนง่าย ไม่ขึ้นกับชื่อภาษาไทย)
export function newReferralCode(rand = Math.random) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let s = 'R'
  for (let i = 0; i < 5; i++) s += chars[Math.floor(rand() * chars.length)]
  return s
}

// นับลีดที่มาจากลิงก์ของผู้แนะนำแต่ละคน (customers.referralCode)
export function referralLeadCounts(customers = []) {
  const out = {}
  for (const [k, v] of Object.entries(referralStats(customers))) out[k] = v.leads
  return out
}

// (v1.0.1174) ต่อรหัสผู้แนะนำ: ลีดทั้งหมด / จองแล้ว / ส่งมอบแล้ว (ส่งมอบ = ขายได้ นับค่าคอมผู้แนะนำ)
export function referralStats(customers = []) {
  const out = {}
  for (const c of customers) {
    if (!c || c.deleted) continue
    const k = String(c.referralCode || '').trim().toUpperCase()
    if (!k) continue
    const o = (out[k] ||= { leads: 0, booked: 0, sold: 0 })
    o.leads++
    if (c.stage === 'booking' || c.stage === 'delivered') o.booked++
    if (c.stage === 'delivered') o.sold++
  }
  return out
}

// (v1.0.1182) ค่าแนะนำเพื่อน: คันละ REFERRAL_RATE เมื่อลูกค้าที่มาจากลิงก์ส่งมอบแล้ว (ไม่ลดจากที่เคยบันทึกไว้)
// ใช้ทั้งหน้า "ลิงก์แนะนำเพื่อน" และรายงาน 18:00 ให้ตัวเลขตรงกัน · owed = ค้างจ่าย
export const REFERRAL_RATE = 5000
export function referrerTotals(r = {}, st = null) {
  const sales = st ? Math.max(st.sold, Number(r.sales) || 0) : (Number(r.sales) || 0)
  // (v1.0.3408) ฟรีแลนซ์ใช้อัตราที่ร้านตั้งให้แต่ละคน (rate) · ยังไม่ตั้ง = 0 ไม่เดา
  const rate = r.kind === 'freelance' ? (Number(r.rate) > 0 ? Math.round(Number(r.rate)) : 0) : REFERRAL_RATE
  const commission = Math.max(Number(r.commission) || 0, sales * rate)
  const paid = Number(r.paid) || 0
  return { sales, commission, paid, owed: Math.max(0, commission - paid) }
}
export function referralOwed(referrers = [], customers = []) {
  const stats = referralStats(customers)
  const rows = (referrers || []).filter(r => r && !r.deleted && r.code)
    .map(r => ({ name: String(r.name || r.code), ...referrerTotals(r, stats[String(r.code).trim().toUpperCase()] || { leads: 0, booked: 0, sold: 0 }) }))
    .filter(r => r.owed > 0).sort((a, b) => b.owed - a.owed)
  return { rows, total: rows.reduce((s, r) => s + r.owed, 0) }
}

// (v1.0.1176) ใส่ UTM ต่อท้ายลิงก์ (รองรับลิงก์ที่มี ?... อยู่แล้ว)
export function withUtm(url, { source = '', medium = '', campaign = '' } = {}) {
  try {
    const u = new URL(String(url || ''), PUBLIC_ORIGIN)
    if (source) u.searchParams.set('utm_source', source)
    if (medium) u.searchParams.set('utm_medium', medium)
    if (campaign) u.searchParams.set('utm_campaign', campaign)
    return u.href
  } catch (e) { return String(url || '') }
}

// ลีดที่เข้าฟอร์มของเราผ่านลิงก์ UTM — นับตาม source|campaign (ตัวพิมพ์เล็ก)
// ทำความสะอาดแบบเดียวกับ cleanUtm ใน workers/leadIntake.js (ตัดอักขระพิเศษ เช่น ! ( ) ทิ้ง) — ไม่งั้นชื่อแคมเปญที่มีอักขระพิเศษจะนับไม่เจอ
const utmClean = v => String(v || '').replace(/[^\w\u0E01-\u0E59 .-]/g, '').trim().slice(0, 60).toLowerCase()
export const utmKey = (source, campaign) => `${utmClean(source)}|${utmClean(campaign)}`

// (v1.0.1180) QR ประจำรุ่นรถในโชว์รูม: ฟอร์มเลือกรุ่นไว้ให้ + นับเป็นลีด walk-in ของรุ่นนั้น
export const showroomUrl = model => withUtm(leadFormUrl({ model }), { source: 'walk-in', medium: 'qr', campaign: String(model || '').trim() })
export const showroomKey = model => utmKey('walk-in', model)
// (v1.0.1188) QR นามบัตรเซลส์: ลีดเข้าชื่อเซลส์คนนั้นทันที (worker ตรวจว่าเป็นผู้ใช้จริงที่ยังใช้งานอยู่)
export const sellerCardUrl = (uid, name = '') => withUtm(leadFormUrl({ seller: uid }), { source: 'walk-in', medium: 'namecard', campaign: String(name || '').trim() })
export function utmLeadCounts(customers = []) {
  const out = {}
  for (const c of customers) {
    if (!c || c.deleted || !c.utmCampaign) continue
    const k = utmKey(c.utmSource, c.utmCampaign)
    out[k] = (out[k] || 0) + 1
  }
  return out
}

// (v1.0.1200) รุ่นที่ขายจริง (ใบจองไม่ถอน ใน 12 เดือนล่าสุด) ที่ยังไม่มี QR ติดรถ — กดเพิ่มทีเดียวทุกรุ่น ไม่ต้องพิมพ์ทีละรุ่น
// คืน [{ model, n }] เรียงจากขายมากสุด · ไม่สนตัวพิมพ์เล็ก/ใหญ่และช่องว่าง
export function soldModelsMissing(bookings = [], existing = [], { today = '', max = 30 } = {}) {
  const key = m => String(m || '').trim().replace(/\s+/g, ' ').toLowerCase()
  const have = new Set((existing || []).map(key))
  const from = today ? `${Number(today.slice(0, 4)) - 1}${today.slice(4, 10)}` : ''
  const n = new Map()
  ;(bookings || []).forEach(b => {
    if (!b || b.deleted || /ถอน|ยกเลิก/.test(String(b.status || ''))) return
    const model = String(b.model || '').trim().replace(/\s+/g, ' ')
    if (!model || have.has(key(model))) return
    if (from && String(b.bookingDate || '').slice(0, 10) < from) return
    const k = key(model)
    const r = n.get(k) || { model, n: 0 }
    r.n++; n.set(k, r)
  })
  return [...n.values()].sort((a, b) => b.n - a.n || a.model.localeCompare(b.model)).slice(0, max)
}
