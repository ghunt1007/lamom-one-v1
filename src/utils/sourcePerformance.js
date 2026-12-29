// ผลลัพธ์จริงของแต่ละช่องทาง Lead — นับจากลูกค้าจริงในระบบ (ไม่ใช่ตัวเลขที่กรอกเองในแคมเปญ)
// กลุ่ม = ลูกค้าที่ "เข้ามา" ในช่วงที่เลือก (createdAt ตามเวลาไทย) แยกตาม source แล้วดูว่าไปถึงไหน:
// จอง (stage booking/delivered หรือมีใบจอง), ส่งมอบ (stage delivered หรือใบจองของเขาส่งมอบแล้ว), เสียดีล (isLost)
// รายได้ = totalIncome ในใบจองของลูกค้ากลุ่มนี้ (ผูกด้วย customerId) — ใช้งบจากแคมเปญ (lead_gen_campaigns) ถ้ามี
import { bangkokDate } from './myDay.js'
import { isDelivered } from './bookingStatus.js'
import { spentIn } from './spentIn.js'

export const SOURCE_INFO = {
  facebook: ['📘', 'Facebook'], line: ['💚', 'LINE'], tiktok: ['🎵', 'TikTok'], instagram: ['📸', 'Instagram'], 'walk-in': ['🚶', 'Walk-in'],
  referral: ['🤝', 'แนะนำ'], google: ['🔍', 'Google'], website: ['🌐', 'เว็บไซต์'], phone: ['📱', 'โทรเข้า'], event: ['🎪', 'บูธ/อีเวนต์'], other: ['📌', 'อื่นๆ'],
}
// ช่องทางในหน้าแคมเปญ (LeadSources.js CHANNEL_MAP) → source ของลูกค้า
const CAMPAIGN_CHANNEL = { social: 'facebook', facebook: 'facebook', google: 'google', line: 'line', referral: 'referral', walkin: 'walk-in', organic: 'website', event: 'event' }

export const normSource = s => {
  const k = String(s || '').trim().toLowerCase()
  if (!k) return 'other'
  if (SOURCE_INFO[k]) return k
  return SAME[k.replace(/[\s\-_./()]+/g, '')] || k
}
// (v1.0.3346) คำที่เขียนต่างกันแต่เป็นช่องทางเดียวกัน (ใบจองจาก Sheet พิมพ์เอง แอปเลือกจากรายการ) · คำที่ไม่แน่ใจปล่อยไว้ตามเดิม
const SAME = Object.fromEntries(Object.entries({
  facebook: 'facebook fb เฟส เฟซ เฟสบุ๊ค เฟซบุ๊ก เฟสบุ๊ก เฟซบุ๊ค เพจ เพจเฟส facebookpage', line: 'lineoa ไลน์ line@ ไลน์oa', tiktok: 'ติ๊กต็อก ติ๊กตอก ติ๊กต๊อก', instagram: 'ig ไอจี',
  'walk-in': 'walkin วอล์คอิน วอล์กอิน วอคอิน หน้าร้าน หน้าโชว์รูม', referral: 'refer แนะนำ เพื่อนแนะนำ ลูกค้าแนะนำ บอกต่อ', google: 'กูเกิล', website: 'web เว็บ เว็บไซต์', phone: 'โทรเข้า โทรศัพท์ โทร call callin', event: 'บูธ อีเวนต์ booth บูธอีเวนต์ ออกบูธ', other: 'อื่นๆ อื่น others',
}).flatMap(([k, l]) => l.split(' ').map(w => [w, k])))
/** ชื่อช่องทางสำหรับแสดงและรวมยอด */
export const sourceName = (v, none = 'ไม่ระบุ') => String(v || '').trim() ? SOURCE_INFO[normSource(v)]?.[1] || String(v).trim() : none

// period: { from: 'YYYY-MM-DD', to: 'YYYY-MM-DD' } (รวมปลายทั้งสองฝั่ง) — from/to ว่าง = ไม่จำกัด
export function inPeriod(date, { from = '', to = '' } = {}) {
  if (!date) return false
  return (!from || date >= from) && (!to || date <= to)
}

/** ลูกค้าคนนี้ไปถึงไหนแล้ว · bks = ใบจองของเขาที่ยังไม่ถอน */
export function reachedOf(c, bks = []) {
  const delivered = c.stage === 'delivered' || bks.some(b => isDelivered(b))
  return { delivered, booked: delivered || c.stage === 'booking' || !!c.bookingId || bks.length > 0 }
}
const isLiveBooking = b => b && !b.deleted && !['ถอนจอง', 'ยกเลิก'].includes(b.status)
export const liveBookings = bookings => { const m = new Map(); (bookings || []).filter(b => isLiveBooking(b) && b.customerId).forEach(b => m.set(b.customerId, [...(m.get(b.customerId) || []), b])); return m }

export function summarizeSources({ customers = [], bookings = [], campaigns = [] }, period = {}) {
  const rows = {}
  const row = k => (rows[k] ||= { source: k, leads: 0, booked: 0, delivered: 0, lost: 0, open: 0, income: 0, spent: 0, daysToBook: [] })
  const bookingsByCustomer = liveBookings(bookings)

  ;(customers || []).filter(c => c && !c.deleted).forEach(c => {
    const created = bangkokDate(c.createdAt)
    if (!inPeriod(created, period)) return
    const r = row(normSource(c.source))
    const bks = bookingsByCustomer.get(c.id) || []
    const { delivered, booked } = reachedOf(c, bks)
    r.leads++
    if (booked) r.booked++
    if (delivered) r.delivered++
    if (c.isLost && !booked) r.lost++
    if (!booked && !c.isLost) r.open++
    r.income += bks.reduce((s, b) => s + (Number(b.totalIncome) || 0), 0)
    if (booked) {
      const firstBook = bks.map(b => (b.bookingDate || '').slice(0, 10)).filter(Boolean).sort()[0]
      if (firstBook && created && firstBook >= created) {
        const [y1, m1, d1] = created.split('-').map(Number), [y2, m2, d2] = firstBook.split('-').map(Number)
        r.daysToBook.push(Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000))
      }
    }
  })

  ;(campaigns || []).filter(c => c && !c.deleted).forEach(c => {
    // (v1.0.3290) แคมเปญคร่อมเดือน แบ่งยอดตามวันที่วิ่ง (เดิมนับทั้งก้อนในเดือนที่เริ่ม เดือนถัดไปจึงดูเหมือนไม่ได้จ่าย)
    const spent = spentIn(c, period, bangkokDate(new Date()))
    if (!spent) return
    const k = CAMPAIGN_CHANNEL[c.channel] || normSource(c.channel)
    row(k).spent += spent
  })

  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
  const list = Object.values(rows).map(r => ({
    ...r,
    icon: SOURCE_INFO[r.source]?.[0] || '📌',
    label: SOURCE_INFO[r.source]?.[1] || r.source,
    bookRate: pct(r.booked, r.leads),
    deliverRate: pct(r.delivered, r.leads),
    avgDaysToBook: r.daysToBook.length ? Math.round(r.daysToBook.reduce((s, x) => s + x, 0) / r.daysToBook.length) : null,
    costPerLead: r.spent && r.leads ? Math.round(r.spent / r.leads) : null,
    roi: r.spent && r.income ? Math.round((r.income - r.spent) / r.spent * 100) : null,
    costPerSale: r.spent && r.delivered ? Math.round(r.spent / r.delivered) : null,
  })).sort((a, b) => b.leads - a.leads || b.delivered - a.delivered)

  const total = list.reduce((t, r) => {
    ;['leads', 'booked', 'delivered', 'lost', 'open', 'income', 'spent'].forEach(k => { t[k] += r[k] })
    return t
  }, { leads: 0, booked: 0, delivered: 0, lost: 0, open: 0, income: 0, spent: 0 })
  total.bookRate = pct(total.booked, total.leads)
  // ช่องทางที่ปิดการขายเก่งที่สุด (ต้องมีอย่างน้อย 5 ราย กันช่องทางที่มี 1 คนแล้วจอง 100% ขึ้นอันดับ)
  const best = list.filter(r => r.leads >= 5).sort((a, b) => b.bookRate - a.bookRate || b.leads - a.leads)[0] || null
  return { rows: list, total, best }
}

// ช่วงเวลาที่เลือกได้ในหน้าเพจ — today = 'YYYY-MM-DD' ตามเวลาไทย
export function periodRange(key, today) {
  const [y, m] = today.split('-').map(Number)
  const ym = (yy, mm) => { const d = new Date(Date.UTC(yy, mm - 1, 1)); return d.toISOString().slice(0, 7) }
  if (key === 'month') return { from: `${today.slice(0, 7)}-01`, to: today }
  if (key === 'last-month') {
    const lm = ym(y, m - 1)
    const end = new Date(Date.UTC(y, m - 1, 0)).toISOString().slice(0, 10)
    return { from: `${lm}-01`, to: end }
  }
  if (key === '3m') return { from: `${ym(y, m - 2)}-01`, to: today }
  if (key === 'year') return { from: `${y}-01-01`, to: today }
  return {}
}

// (v1.0.1189) ลีดที่เข้ามาทาง "ลิงก์/QR ของเราเอง" แยกตามจุดที่สแกน/กด — ดูว่า QR ไหนคุ้มที่จะพิมพ์ต่อ
// (v1.0.1199) ย้ายไป entryPoints.js (ไฟล์ล้วน ใช้ได้ทั้งแอปและรายงาน 18:00 บน worker)
export { ENTRY_INFO, entryPointOf } from './entryPoints.js'
import { ENTRY_INFO, entryPointOf } from './entryPoints.js'
export function summarizeEntryPoints({ customers = [], bookings = [] }, period = {}) {
  const mapped = (customers || []).map(c => { const k = entryPointOf(c); return k ? { ...c, source: k } : null }).filter(Boolean)
  const { rows, total } = summarizeSources({ customers: mapped, bookings, campaigns: [] }, period)
  return { rows: rows.map(r => ({ ...r, icon: ENTRY_INFO[r.source]?.[0] || '📌', label: ENTRY_INFO[r.source]?.[1] || r.source })), total }
}
