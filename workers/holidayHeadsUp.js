// (v1.0.2419) รายงาน LINE 09:00/18:00 บอกวันหยุดข้างหน้า (จากหน้าปฏิทินวันหยุดในแอป)
// วันหยุดราชการ/ธนาคาร (type national) → ธนาคาร/ไฟแนนซ์ปิด: เบิกเงิน ยื่นไฟแนนซ์ ส่งมอบที่ต้องรอเงิน ต้องเคลียร์ก่อน
const DOW = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.']
const pad = n => String(n).padStart(2, '0')
function addDays(ymd, n) { const d = new Date(ymd + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
function label(ymd) {
  const d = new Date(ymd + 'T00:00:00Z')
  return `${DOW[d.getUTCDay()]} ${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear() + 543}`
}

import { isOpenBooking } from '../src/utils/bookingStatus.js'
import { closedClash } from '../src/utils/closedDay.js'
import { TH_MONTHS } from './thaiClock.js'

// holidays = [{ date, name, type, showroomOpen, deleted }] · คืนอาร์เรย์บรรทัด (ว่าง = ไม่มีวันหยุดใกล้ๆ)
// bookings (ไม่บังคับ) → ใบจองที่ยังไม่ส่งมอบแต่นัดส่งมอบตรงวันหยุดธนาคาร (เงินไฟแนนซ์/โอนเข้าไม่ได้วันนั้น)
export function holidayHeadsUp(holidays = [], today, { days = 3, includeToday = false, bookings = null, drives = null, appts = null, service = null } = {}) {
  if (!today) return []
  const by = new Map()
  for (const h of holidays || []) {
    if (!h || h.deleted || !h.date) continue
    const d = String(h.date).slice(0, 10)
    if (!by.has(d)) by.set(d, [])
    by.get(d).push(h)
  }
  const rows = []
  for (let i = includeToday ? 0 : 1; i <= days; i++) {
    const d = addDays(today, i)
    const hs = by.get(d)
    if (!hs) continue
    const when = i === 0 ? 'วันนี้' : i === 1 ? 'พรุ่งนี้' : i === 2 ? 'มะรืน' : ''
    const names = [...new Set(hs.map(h => String(h.name || 'วันหยุด').trim()))].join(' / ')
    const closed = hs.some(h => h.showroomOpen === false)
    rows.push({ d, bank: hs.some(h => h.type === 'national'), text: `${when ? when + ' ' : ''}${label(d)} ${names}${closed ? ' (โชว์รูมปิด)' : ''}` })
  }
  if (!rows.length) return []
  const bankSoon = rows.some(r => r.bank && r.d !== today)
  const bankDays = new Set(rows.filter(r => r.bank).map(r => r.d))
  const shutDays = new Set([...by].filter(([d, hs]) => rows.some(r => r.d === d) && hs.some(h => h.showroomOpen === false)).map(([d]) => d)) // (v1.0.2998)
  const onShut = (bookings || []).filter(b => b && !b.deleted && isOpenBooking(b) && shutDays.has(String(b.deliveryDate || '').slice(0, 10)))
  const onHol = (bookings || []).filter(b => b && !b.deleted && isOpenBooking(b) && bankDays.has(String(b.deliveryDate || '').slice(0, 10)))
  // (v1.0.3054) นัดทดลองขับ / นัดมาโชว์รูม / นัดเข้าศูนย์ ตรงวันที่โชว์รูมปิด (เดิมเตือนแค่นัดส่งมอบ)
  let other = []
  try { other = shutDays.size ? closedClash(new Map([...shutDays].map(d => [d, ''])), { drives: drives || [], appts: [...(appts || []), ...(service || []).map(a => ({ ...a, purpose: 'service' }))] }) : [] } catch {}
  const svc = new Set((service || []).filter(a => a && !a.deleted).map(a => String(a.date || '').slice(0, 10) + '|' + String(a.custName || '')))
  const otherTxt = other.slice(0, 4).map(x => `${x.what === 'มาโชว์รูม' && svc.has(x.date + '|' + x.name) ? 'เข้าศูนย์' : x.what} ${String(x.name).trim()} (${label(x.date)}${x.time ? ' ' + x.time : ''})`).join(', ')
  return [
    `🎌 วันหยุด: ${rows.map(r => r.text).join(' · ')}`,
    ...(bankSoon ? ['   ธนาคาร/ไฟแนนซ์ปิด — เบิกเงิน ยื่นไฟแนนซ์ และส่งมอบที่ต้องรอเงินเข้า เคลียร์ให้จบก่อนวันหยุด'] : []),
    ...(onHol.length ? [`   ⚠️ นัดส่งมอบตรงวันหยุดธนาคาร ${onHol.length} ใบ: ${onHol.slice(0, 3).map(b => `${String(b.custName || 'ไม่ระบุชื่อ').trim()} (${label(String(b.deliveryDate).slice(0, 10))}${b.status ? ' · ' + b.status : ''})`).join(', ')}${onHol.length > 3 ? ` และอีก ${onHol.length - 3} ใบ` : ''} — เช็กเงินเข้าก่อนวันหยุด`] : []),
    ...(onShut.length ? [`   🚪 นัดส่งมอบตรงวันที่โชว์รูมปิด ${onShut.length} ใบ: ${onShut.slice(0, 3).map(b => `${String(b.custName || 'ไม่ระบุชื่อ').trim()} (${label(String(b.deliveryDate).slice(0, 10))})`).join(', ')}${onShut.length > 3 ? ` และอีก ${onShut.length - 3} ใบ` : ''} — ควรโทรเลื่อน`] : []),
    ...(other.length ? [`   🚪 นัดลูกค้าตรงวันที่โชว์รูมปิด ${other.length} นัด: ${otherTxt}${other.length > 4 ? ` และอีก ${other.length - 4} นัด` : ''} — ควรโทรเลื่อน`] : []),
  ]
}

// (v1.0.2424) คำสั่ง LINE "วันหยุด" / "พรุ่งนี้ธนาคารหยุดไหม" / "วันหยุดเดือนหน้า"
export function isHolidayQuestion(t) {
  const s = String(t || '').replace(/\s+/g, '').replace(/(?:ครับ|คับ|ค่ะ|คะ|จ้า)$/, '').replace(/[?？]+$/, '')
  if (!s || s.length > 40) return false
  // (v1.0.3082) "วันหยุดปี 2570" · "วันหยุดประเพณีปีหน้าครบไหม" → ทั้งปี (holidayYearOf)
  if (/^(?:มี)?วันหยุด(?:ตาม)?(?:ประเพณี|นักขัตฤกษ์|บริษัท)?(?:ประจำ)?ปี(?:หน้า|นี้|25[6-9]\d)(?:ครบ(?:13วัน)?(?:หรือยัง|ไหม|มั้ย|ยัง)?|มี)?(?:วันไหน(?:บ้าง)?|อะไร(?:บ้าง)?|บ้าง|กี่วัน)?$/.test(s)) return true
  return /^(?:มี)?วันหยุด(?:ธนาคาร|ราชการ|ร้าน|โชว์รูม|นักขัตฤกษ์|ยาว)?(?:เดือนนี้|เดือนหน้า|ปีนี้|ปีหน้า|ช่วงนี้|ต่อไป|ถัดไป|ที่จะถึง)?(?:มี)?(?:วันไหน(?:บ้าง)?|อะไร(?:บ้าง)?|บ้าง|ไหม|มั้ย|เมื่อไร|เมื่อไหร่|กี่วัน)?$/.test(s)
    || /^(?:วันนี้|พรุ่งนี้|มะรืน(?:นี้)?)(?:ธนาคาร|แบงก์|แบงค์|ไฟแนนซ์|ร้าน|โชว์รูม)?(?:หยุด|ปิด)(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า|หรือไม่)?$/.test(s)
    || /^(?:ธนาคาร|แบงก์|แบงค์)(?:หยุด|ปิด)(?:วันไหน|เมื่อไร|เมื่อไหร่|บ้าง)(?:บ้าง)?$/.test(s)
    // (v1.0.3095) "ปีใหม่ร้านหยุดวันไหน" · "ร้านหยุดวันไหนบ้าง" · "วันหยุดปีใหม่" · "ช่วงปีใหม่หยุดกี่วัน"
    || /^(?:ช่วง|เทศกาล)?(?:ปีใหม่)?(?:ร้าน|โชว์รูม|บริษัท|เรา)?(?:หยุด|ปิด)(?:ปีใหม่)?(?:วันไหน|เมื่อไร|เมื่อไหร่|กี่วัน|บ้าง)(?:บ้าง)?$/.test(s)
    || /^(?:วันหยุด|หยุด)(?:ช่วง|เทศกาล)?ปีใหม่(?:วันไหน|เมื่อไร|เมื่อไหร่|กี่วัน|บ้าง)?(?:บ้าง)?$/.test(s)
}

// (v1.0.3082) ถามเป็นปี ("ปีนี้" / "ปีหน้า" / "ปี 2570") → ปี ค.ศ. ของคำถาม · ไม่ได้ถามเป็นปี → null
export function holidayYearOf(t, today) {
  const s = String(t || '').replace(/\s+/g, '')
  const y = +String(today).slice(0, 4)
  const be = /ปี(25[6-9]\d)/.exec(s)
  if (be) return +be[1] - 543
  if (/ปีหน้า/.test(s)) return y + 1
  if (/ปีนี้/.test(s)) return y
  return null
}
export function holidayYearText(holidays = [], year) {
  const y = String(year)
  const rows = (holidays || []).filter(h => h && !h.deleted && String(h.date || '').startsWith(y + '-'))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const trad = new Set(rows.filter(h => h.type !== 'special' && !(Array.isArray(h.departments) && h.departments.length)).map(h => String(h.date).slice(0, 10))).size
  if (!rows.length) return `📅 ปี ${+y + 543} ยังไม่มีวันหยุดในปฏิทิน — เพิ่มได้ที่เมนู ปฏิทินวันหยุด (กด 📥 เพิ่มวันหยุดที่ราชการประกาศได้ทีเดียว)`
  return [`📅 วันหยุดปี ${+y + 543}: ${rows.length} รายการ`,
    `⚖️ วันหยุดตามประเพณีที่ทุกฝ่ายหยุด ${trad} วัน ${trad >= 13 ? '✅ ครบ 13 วันตามกฎหมาย' : `— ยังขาด ${13 - trad} วัน (กฎหมายอย่างน้อย 13 วัน รวมวันแรงงาน)`}`,
    ...rows.slice(0, 30).map(h => { const d = String(h.date).slice(0, 10); return `• ${d.slice(8, 10)}/${d.slice(5, 7)} ${String(h.name || 'วันหยุด').trim()}${h.type === 'national' ? ' 🏦' : ''}${Array.isArray(h.departments) && h.departments.length ? ` (${h.departments.join(', ')})` : ''}` }),
    ...(rows.length > 30 ? [`… และอีก ${rows.length - 30} รายการ`] : []),
    ...(rows.some(h => h.type === 'national') ? ['🏦 = ธนาคาร/ไฟแนนซ์ปิด'] : [])].join('\n')
}

export function holidayListText(holidays = [], today, { days = 60 } = {}) {
  const until = addDays(today, days)
  const rows = (holidays || []).filter(h => h && !h.deleted && h.date && String(h.date).slice(0, 10) >= today && String(h.date).slice(0, 10) <= until)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const near = holidayHeadsUp(holidays, today, { includeToday: true, days: 2 })
  const tom = addDays(today, 1)
  const tomHol = rows.find(h => String(h.date).slice(0, 10) === tom)
  const th = rows.find(h => String(h.date).slice(0, 10) === today)
  const head = (tomHol ? `🎌 พรุ่งนี้ ${label(tom)} เป็นวันหยุด (${String(tomHol.name || 'วันหยุด').trim()})${tomHol.type === 'national' ? ' — ธนาคาร/ไฟแนนซ์ปิด' : ''}` : `✅ พรุ่งนี้ ${label(tom)} ไม่ใช่วันหยุดในปฏิทิน`) + (th ? `\n🎌 วันนี้ ${label(today)} เป็นวันหยุด (${String(th.name || 'วันหยุด').trim()})` : `\n📅 วันนี้ ${label(today)} ไม่ใช่วันหยุด`)
  if (!rows.length) return [head, `📅 อีก ${days} วันข้างหน้ายังไม่มีวันหยุดในปฏิทิน (เพิ่มได้ที่เมนู ปฏิทินวันหยุด ในแอป)`].join('\n')
  return [head, '', `📅 วันหยุด ${days} วันข้างหน้า`, ...rows.slice(0, 15).map(h => `• ${label(String(h.date).slice(0, 10))} ${String(h.name || 'วันหยุด').trim()}${h.type === 'national' ? ' 🏦' : ''}${h.showroomOpen === false ? ' (โชว์รูมปิด)' : ''}`),
    ...(rows.some(h => h.type === 'national') ? ['🏦 = ธนาคาร/ไฟแนนซ์ปิด'] : []), ...(near.length && !tomHol ? ['', ...near] : [])].join('\n')
}

// (v1.0.2450) นัดผ่าน LINE (ทดลองขับ/เข้าโชว์รูม) ตรงวันหยุดในปฏิทิน → ต่อท้ายคำตอบให้รู้ทันที (ยังบันทึกนัดตามที่สั่ง)
// โชว์รูมปิด = เตือนให้เลื่อน · วันหยุดราชการ = บอกว่าธนาคาร/ไฟแนนซ์ปิด · ไม่ใช่วันหยุด = null
export function holidayNoteFor(holidays = [], date) {
  const d = String(date || '').slice(0, 10)
  const h = (holidays || []).find(x => x && !x.deleted && String(x.date || '').slice(0, 10) === d)
  if (!h) return null
  const name = String(h.name || 'วันหยุด').trim()
  if (h.showroomOpen === false) return `⚠️ ${label(d)} ตรงกับ${name} — โชว์รูมปิดวันนั้น ควรเลื่อนนัด (พิมพ์ "เลื่อนนัด ชื่อลูกค้า วันใหม่ เวลา")`
  return `🎌 ${label(d)} ตรงกับ${name}${h.type === 'national' ? ' — ธนาคาร/ไฟแนนซ์ปิด' : ''}`
}

// (v1.0.3244) "1/1 ร้านหยุดไหม" / "วันที่ 1 ม.ค. หยุดไหม" / "ร้านเปิดวันที่ 1 ไหม" → วันนั้นในปฏิทินวันหยุด (ข้อความผ่าน thaiMonthDates มาแล้ว: "1 ม.ค." → "1/1")
export function holidayDateAsk(t, today) {
  let s = String(t || '').replace(/\s+/g, '').replace(/(?:ครับ|คับ|ค่ะ|คะ|จ้า)$/, '').replace(/[?？]+$/, '')
  if (!s || s.length > 40 || !today) return ''
  for (const [w, n] of TH_MONTHS) s = s.replace(new RegExp(`(\\d{1,2})(?:${w})`), `$1/${n}`)
  const Q = '(?:ไหม|มั้ย|หรือเปล่า|รึเปล่า|หรือไม่|ป่าว|ปะ)'
  const m = s.match(new RegExp(`^(?:วันที่)?(\\d{1,2})(?:/(\\d{1,2}))?(?:/\\d{2,4})?(?:นี้)?(?:ร้าน|โชว์รูม|บริษัท|เรา|ธนาคาร|แบงก์|แบงค์|ไฟแนนซ์)?(?:หยุด|ปิด|เปิด|ทำงาน)${Q}$`))
    || s.match(new RegExp(`^(?:ร้าน|โชว์รูม|บริษัท|เรา|ธนาคาร|แบงก์|แบงค์|ไฟแนนซ์)?(?:หยุด|ปิด|เปิด|ทำงาน)วันที่(\\d{1,2})(?:/(\\d{1,2}))?(?:/\\d{2,4})?${Q}$`))
  if (!m) return ''
  const d = +m[1], y0 = +today.slice(0, 4), m0 = +today.slice(5, 7), d0 = +today.slice(8, 10)
  let mo = m[2] ? +m[2] : (d >= d0 ? m0 : m0 + 1), y = y0
  if (mo > 12) { mo -= 12; y++ }
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return ''
  if (m[2] && (mo < m0 || (mo === m0 && d < d0))) y++ // วันที่ผ่านไปแล้วปีนี้ = ปีหน้า
  const iso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  return Number.isNaN(Date.parse(iso)) ? '' : iso
}
export function holidayDateText(holidays = [], date) {
  const h = (holidays || []).find(x => x && !x.deleted && String(x.date || '').slice(0, 10) === date)
  if (!h) return `📅 ${label(date)} ไม่มีวันหยุดในปฏิทินวันหยุดของร้าน\n💡 ถ้าร้านจะหยุดวันนั้น เพิ่มได้ที่เมนู ปฏิทินวันหยุด ในแอป แล้วระบบจะเตือนนัดที่ชนให้`
  const name = String(h.name || 'วันหยุด').trim()
  return [`🎌 ${label(date)} ตรงกับ${name}`, h.showroomOpen === false ? '🔒 โชว์รูมปิดวันนั้น' : h.showroomOpen === true ? '🟢 โชว์รูมเปิดตามปกติ' : 'ℹ️ ยังไม่ได้ระบุว่าโชว์รูมเปิดหรือปิด (ตั้งได้ในปฏิทินวันหยุด)', ...(h.type === 'national' ? ['🏦 ธนาคาร/ไฟแนนซ์ปิด'] : [])].join('\n')
}
