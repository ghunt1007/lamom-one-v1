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
  // (v1.0.1675) "ปีนี้เดือนไหนส่งมอบเยอะสุด" → เดือนที่ดีที่สุด (สรุปทั้งปี) ไม่ใช่ตารางรายเซลส์
  if (/เดือน\s*ไหน/.test(s) && /(?:เยอะ|มาก|ดี|สูง)\s*(?:ที่)?\s*สุด/.test(s) && !/ราย|แยก|แต่ละ|ทุก|ย้อนหลัง/.test(s)) return null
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
    if (!b || b.deleted || !DELIVERED.includes(b.status)) continue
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
    if (!b || b.deleted || !DELIVERED.includes(b.status)) return false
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

// (v1.0.1669) "ตุลาคมส่งมอบกี่คัน" / "วิภาส่งมอบเดือน ต.ค. กี่คัน" / "ส่งมอบเดือน 10 ปี 2568" → { kind:'dlvmonth', year(ค.ศ.), month(0-11) }
// เดือนที่ระบุชื่อ/เลขเท่านั้น ("เดือนนี้/เดือนที่แล้ว" ใช้สรุปยอดเดือนเดิม) · ไม่ระบุปี = ครั้งล่าสุดที่ผ่านมา (เดือนที่ยังไม่ถึงปีนี้ = ปีที่แล้ว)
const MONTH_RE = [/มกรา|ม\.\s*ค\./, /กุมภา|ก\.\s*พ\./, /มีนา|มี\.\s*ค\./, /เมษา|เม\.\s*ย\./, /พฤษภา|พ\.\s*ค\./, /มิถุนา|มิ\.\s*ย\./,
  /กรกฎา|ก\.\s*ค\./, /สิงหา|ส\.\s*ค\./, /กันยา|ก\.\s*ย\./, /ตุลา|ต\.\s*ค\./, /พฤศจิกา|พ\.\s*ย\./, /ธันวา|ธ\.\s*ค\./]
// (v1.0.1670) หาเดือนที่ระบุในข้อความ → { year, month, rest(ข้อความที่แทนเดือนด้วย "เดือนนี้") } · ไม่มี = null
const MONTH_WORD = /(?:เดือน\s*)?(?:(?:มกรา|กุมภา|มีนา|เมษา|พฤษภา|มิถุนา|กรกฎา|สิงหา|กันยา|ตุลา|พฤศจิกา|ธันวา)(?:คม|ยน|พันธ์)?|(?:ม|ก|มี|เม|พ|มิ|ส|ต|ธ)\.\s*(?:ค|พ|ย)\.)|เดือน\s*(?:ที่\s*)?\d{1,2}(?!\d)/
export function monthMention(s, today = ymdBangkok(new Date())) {
  s = String(s || '')
  let month = MONTH_RE.findIndex(re => re.test(s))
  if (month < 0) { const n = s.match(/เดือน\s*(?:ที่\s*)?(\d{1,2})(?!\d)/); if (n && +n[1] >= 1 && +n[1] <= 12) month = +n[1] - 1 }
  if (month < 0) return null
  const now = +String(today).slice(0, 4), curM = +String(today).slice(5, 7) - 1
  const y = s.match(/((?:25|20)\d\d)/)
  const year = y ? (+y[1] > 2400 ? +y[1] - 543 : +y[1]) : /ปี\s*(?:ที่แล้ว|ก่อน)/.test(s) ? now - 1 : month > curM ? now - 1 : now
  const rest = s.replace(MONTH_WORD, ' เดือนนี้ ').replace(/(?:ปี\s*)?(?:25|20)\d\d|ปี\s*(?:ที่แล้ว|ก่อน|นี้)/g, ' ').replace(/\s+/g, ' ').trim()
  return { year, month, rest }
}
export function dlvMonthSpec(s, today = ymdBangkok(new Date())) {
  s = String(s || '')
  if (!/ส่ง\s*มอบ|ออก\s*รถ/.test(s) || /คาดการณ์|พยากรณ์|คาดว่า|น่าจะ|ทันเป้า|นัด|เดือน\s*หน้า|เตรียม|ค้าง|ยัง\s*ไม่|ขาด|ล่าช้า|ปี\s*หน้า/.test(s)) return null
  const m = monthMention(s, today)
  return m ? { kind: 'dlvmonth', year: m.year, month: m.month } : null
}

const dmyBE = d => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${+d.slice(0, 4) + 543}` : '')
// ข้อความตอบ: รถที่ส่งมอบในเดือนนั้น (ของเซลส์ที่ระบุ หรือทุกคน + แยกเซลส์)
export function dlvMonthText(bookings = [], { year, month, seller = '' } = {}) {
  const label = `${TH_MONTHS[month]} ${beYear(year)}`
  const sw = seller ? ` · 👤 ${seller}` : ''
  const rows = deliveredRows(bookings, { seller, year, month })
  if (!rows.length) return `🏁 ${label}${sw} ยังไม่มีรถที่ส่งมอบแล้ว`
  const lines = [`🏁 ส่งมอบ ${label}${sw} — ${rows.length} คัน`]
  if (!seller) {
    const by = {}; rows.forEach(({ b }) => { const n = String(b.salesName || '').trim() || 'ไม่ระบุเซลส์'; by[n] = (by[n] || 0) + 1 })
    const top = Object.entries(by).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'th'))
    lines.push(`👥 ${top.slice(0, 10).map(([n, c]) => `${n} ${c}`).join(' · ')}${top.length > 10 ? ` และอีก ${top.length - 10} คน` : ''}`)
  }
  for (const { b, day } of rows.slice(0, 15)) {
    const car = [b.brand, b.model].filter(Boolean).join(' ')
    lines.push(`• ${dmyBE(day)} ${String(b.custName || 'ลูกค้า').trim()}${car ? ' — ' + car : ''}${seller ? '' : b.salesName ? ' · ' + String(b.salesName).trim() : ''}`)
  }
  if (rows.length > 15) lines.push(`…และอีก ${rows.length - 15} คัน`)
  return lines.join('\n')
}
