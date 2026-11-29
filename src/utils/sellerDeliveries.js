// (v1.0.1657) ส่งมอบรายเซลส์ แยกปี/เดือน — ฟังก์ชันล้วน ใช้ร่วมกันทั้งหน้า /analytics/seller-deliveries และ LAMI
// นับเฉพาะใบจองที่สถานะส่งมอบแล้ว (DELIVERED) · วันที่ = วันส่งมอบจริง → วันตัดตัวเลข → วันนัดส่งมอบ
// ใบที่ส่งมอบแล้วแต่ไม่มีวันที่ นับแยกเป็น "ไม่มีวันที่" (ไม่เดาเดือนให้)
import { DELIVERED, deliveryDay, normName } from './salesMetrics.js'
import { ymdBangkok } from './format.js'

export const TH_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
export const beYear = ce => +ce + 543

// (v1.0.1657) คำถาม "<เซลส์> ส่งมอบปีไหน เดือนไหน กี่คัน" → { kind:'sellerdlv', year(ค.ศ.)|null } · ไม่ใช่ = null
export function sellerDlvSpec(s) {
  if (!/ส่ง\s*มอบ|ออกรถ|ตัด\s*ตัวเลข/.test(s)) return null
  const split = /(?:ปี|เดือน)\s*ไหน|ราย\s*(?:ปี|เดือน)|แยก\s*(?:ปี|เดือน|ราย)|แต่ละ\s*(?:ปี|เดือน)|ทุก\s*ปี|ย้อนหลัง|ราย\s*(?:เซลส์|เซล|คน)|(?:เซลส์|เซล)\s*แต่ละ\s*คน|ทั้งหมด\s*กี่\s*คัน|ปี\s*(?:25|20)\d\d|แต่ละ\s*(?:เซลส์|เซลล์|เซล|คน)|(?:เซลส์|เซลล์|เซล).{0,12}ปี\s*(?:นี้|ที่แล้ว|ก่อน)/.test(s)
  if (!split || /คาดการณ์|พยากรณ์|คาดว่า|น่าจะ|ทันเป้า|ถึงเป้า|เดือนหน้า|ปีหน้า|นัด|ใบไหน|คันไหน|เตรียม/.test(s)) return null
  const y = s.match(/ปี\s*((?:25|20)\d\d)/)
  const now = +String(ymdBangkok(new Date()) || '').slice(0, 4) || new Date().getFullYear()
  const year = y ? (+y[1] > 2400 ? +y[1] - 543 : +y[1]) : /ปี\s*นี้/.test(s) ? now : /ปี\s*(?:ที่แล้ว|ก่อน)/.test(s) ? now - 1 : null
  return { kind: 'sellerdlv', year }
}

const emptyYear = () => ({ months: Array(12).fill(0), total: 0 })

// คืน { sellers:[{key,name,total,noDate,years:{[ce]:{months[12],total}}}], years:[ce desc], total, noDate }
export function sellerDeliveries(bookings = []) {
  const map = new Map()
  const yearsSet = new Set()
  let total = 0, noDate = 0
  for (const b of bookings || []) {
    if (!b || !DELIVERED.includes(b.status)) continue
    const raw = String(b.salesName || '').trim()
    const key = normName(raw) || '—'
    let s = map.get(key)
    if (!s) { s = { key, name: raw || 'ไม่ระบุเซลส์', total: 0, noDate: 0, years: {} }; map.set(key, s) }
    s.total++; total++
    const d = deliveryDay(b)
    if (!d) { s.noDate++; noDate++; continue }
    const y = +d.slice(0, 4), m = +d.slice(5, 7) - 1
    if (!(y > 1900) || !(m >= 0 && m < 12)) { s.noDate++; noDate++; continue }
    yearsSet.add(y)
    const yr = s.years[y] || (s.years[y] = emptyYear())
    yr.months[m]++; yr.total++
  }
  const sellers = [...map.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'th'))
  return { sellers, years: [...yearsSet].sort((a, b) => b - a), total, noDate }
}

// รายการรถของเซลส์คนหนึ่งในปี/เดือนที่เลือก (month 0-11 หรือ null = ทั้งปี; year null = ทุกปี)
export function deliveredRows(bookings = [], { seller = '', year = null, month = null } = {}) {
  const k = normName(seller)
  return (bookings || []).filter(b => {
    if (!b || !DELIVERED.includes(b.status)) return false
    if (k && (normName(b.salesName) || '—') !== k) return false
    const d = deliveryDay(b)
    if (year == null) return month == null || (d && +d.slice(5, 7) - 1 === month)
    if (!d || +d.slice(0, 4) !== +year) return false
    return month == null || +d.slice(5, 7) - 1 === month
  }).map(b => ({ b, day: deliveryDay(b) })).sort((a, b) => (b.day || '').localeCompare(a.day || ''))
}

// ข้อความตอบ LAMI/LINE: "<เซลส์> ส่งมอบปีไหน เดือนไหน กี่คัน"
export function sellerDeliveriesText(bookings = [], { seller = '', year = null } = {}) {
  const r = sellerDeliveries(bookings)
  const k = normName(seller)
  const list = k ? r.sellers.filter(s => s.key === k || s.key.includes(k) || k.includes(s.key)) : r.sellers
  if (!r.total) return '🚗 ยังไม่มีใบจองที่สถานะส่งมอบแล้วในระบบ'
  if (k && !list.length) return `🚗 ไม่พบยอดส่งมอบของ “${seller}” (มีเซลส์ที่ส่งมอบแล้ว ${r.sellers.length} คน)`
  const lines = []
  for (const s of list.slice(0, k ? 3 : 15)) {
    const ys = Object.keys(s.years).map(Number).filter(y => year == null || y === +year).sort((a, b) => b - a)
    const inYears = ys.reduce((n, y) => n + s.years[y].total, 0)
    lines.push(`👤 ${s.name} — ส่งมอบ${year != null ? `ปี ${beYear(year)}` : 'ทั้งหมด'} ${year != null ? inYears : s.total} คัน`)
    for (const y of ys) {
      const mm = s.years[y].months.map((n, i) => (n ? `${TH_MONTHS[i]} ${n}` : '')).filter(Boolean).join(' · ')
      lines.push(`  ปี ${beYear(y)}: ${s.years[y].total} คัน (${mm})`)
    }
    if (year == null && s.noDate) lines.push(`  ไม่มีวันที่ส่งมอบ: ${s.noDate} คัน`)
  }
  if (!k && r.sellers.length > 15) lines.push(`…และอีก ${r.sellers.length - 15} คน`)
  return lines.join('\n')
}
