// (v1.0.2806) อ่านยอดเงิน/วันที่จากคำตอบ AI แบบผ่อนปรน — AI บางทีตอบตามที่พิมพ์ในเอกสาร
// "5,000.-" "1.2 ล้าน" "๘๕๐,๐๐๐" "22/12/2569" "22 ธ.ค. 69" · เดิมช่องเหล่านี้กลายเป็น 0/ว่างเงียบๆ
// หลักการ: ตีความได้ทางเดียวเท่านั้นจึงรับ กำกวม (หลายตัวเลข ช่วงราคา วันที่ไม่มีจริง) = 0/ว่าง ไม่เดา
const thaiDigits = s => s.replace(/[๐-๙]/g, d => String(d.charCodeAt(0) - 0xE50))
const text = v => v == null || typeof v === 'object' ? '' : thaiDigits(String(v)).trim()

const UNIT = { 'ล้าน': 1e6, 'แสน': 1e5, 'หมื่น': 1e4, 'พัน': 1e3, k: 1e3 }

export function looseNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  const s = text(v).replace(/[−–]/g, '-').replace(/(\d)[,\s](?=\d{3}(?!\d))/g, '$1').replace(/\.\s*-+\s*(?=\D|$)/g, ' ')
  const all = s.match(/\d+(?:\.\d+)?/g) || []
  if (all.length !== 1) return 0
  const m = s.match(/^([^\d]*?)(-?)\s*฿?\s*(\d+(?:\.\d+)?)\s*(ล้าน|แสน|หมื่น|พัน|k(?![a-z]))?/i)
  if (!m || /[A-Za-z(]$/.test(m[1]) || /^[A-Za-z]/.test(s.slice(m[0].length))) return 0
  const n = Number(m[3]) * (m[4] ? UNIT[m[4].toLowerCase()] : 1) * (m[2] ? -1 : 1)
  return Number.isFinite(n) ? Math.round(n * 1e6) / 1e6 : 0
}

const MONTHS = [['ม.ค.', 'มกราคม', 'jan'], ['ก.พ.', 'กุมภาพันธ์', 'feb'], ['มี.ค.', 'มีนาคม', 'mar'], ['เม.ย.', 'เมษายน', 'apr'], ['พ.ค.', 'พฤษภาคม', 'may'], ['มิ.ย.', 'มิถุนายน', 'jun'],
  ['ก.ค.', 'กรกฎาคม', 'jul'], ['ส.ค.', 'สิงหาคม', 'aug'], ['ก.ย.', 'กันยายน', 'sep'], ['ต.ค.', 'ตุลาคม', 'oct'], ['พ.ย.', 'พฤศจิกายน', 'nov'], ['ธ.ค.', 'ธันวาคม', 'dec']]
const plain = s => s.replace(/[.\s]/g, '').toLowerCase()
const monthOf = w => {
  const k = plain(w)
  return k ? MONTHS.findIndex(([a, b, e]) => k === plain(a) || k === b || k === b.replace(/(?:คม|ยน|พันธ์)$/, '') || (/^[a-z]+$/.test(k) && k.startsWith(e))) + 1 : 0
}
// เดือนจากเลข 1–12 หรือชื่อเดือน ("ม.ค." "มกราคม 2569" "Jan") → 1–12 · ไม่รู้ = 0
export function looseMonth(v) {
  const s = text(v), n = Number(s)
  return s && Number.isInteger(n) ? (n >= 1 && n <= 12 ? n : 0) : monthOf(s.replace(/[\d\s'’/-]+$/, ''))
}
// ปี 2 หลัก: 50 ขึ้นไป = พ.ศ. (69 → 2569) ต่ำกว่านั้น = ค.ศ. (26 → 2026)
const yearOf = y => { const n = Number(y), full = y.length === 2 ? (n >= 50 ? 2500 + n : 2000 + n) : n; return full > 2400 ? full - 543 : full }
const iso = (y, m, d) => {
  const t = new Date(Date.UTC(y, m - 1, d))
  return y >= 1900 && y <= 2150 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : ''
}

export function looseDate(v) {
  const s = text(v)
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/)
  if (m) return iso(yearOf(m[1]), Number(m[2]), Number(m[3]))
  m = s.match(/^(\d{1,2})\s*[-/.]\s*(\d{1,2})\s*[-/.]\s*(\d{4}|\d{2})(?!\d)/) // ไทย = วัน/เดือน/ปี เสมอ
  if (m) return iso(yearOf(m[3]), Number(m[2]), Number(m[1]))
  m = s.match(/^(?:วันที่\s*)?(\d{1,2})[\s-]*([ก-๙.\s]+?|[A-Za-z]+\.?)[\s,-]*(?:พ\.?\s?ศ\.?|ค\.?\s?ศ\.?)?\s*(\d{4}|\d{2})(?!\d)/)
  const mo = m && monthOf(m[2])
  return mo ? iso(yearOf(m[3]), mo, Number(m[1])) : ''
}

// วันที่พร้อมเวลา → "YYYY-MM-DDTHH:MM" (ไม่มีเวลา = เฉพาะวันที่)
export function looseDateTime(v) {
  const d = looseDate(v)
  if (!d) return ''
  const t = text(v).match(/(?:^|[T\s,])([01]?\d|2[0-3])[:.]([0-5]\d)(?::[0-5]\d)?(?:[.\d]*)(?:Z|\s*(?:น\.?)?)\s*$/)
  return t ? `${d}T${t[1].padStart(2, '0')}:${t[2]}` : d
}

// เวลา "9:05" "14.30 น." "09:05:11" → "HH:MM"
export function looseTime(v) {
  const m = text(v).match(/^(?:เวลา\s*)?([01]?\d|2[0-3])[:.]([0-5]\d)(?::[0-5]\d)?\s*(?:น\.?)?$/)
  return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''
}

// (v1.0.2807) ช่องแบบตัวเลือก — AI ตอบเป็นภาษาไทยแทนรหัสที่ขอ
// ผลไฟแนนซ์: ไม่ชัด = 'pending' (ไม่เดาว่าผ่านหรือไม่ผ่าน)
export function looseFinResult(v) {
  const t = text(v).toLowerCase().replace(/\s+/g, '')
  if (/^(approved|rejected|conditional|pending)$/.test(t)) return t
  if (!t || /^(รอ|กำลัง|pending)|อยู่ระหว่าง|ยังไม่/.test(t)) return 'pending'
  if (/มีเงื่อนไข|ตามเงื่อนไข|conditional/.test(t)) return 'conditional'
  if (/ไม่(ผ่าน)?(การ)?(อนุมัติ|ผ่าน)|ปฏิเสธ|reject|declin|notapprov/.test(t)) return 'rejected'
  return /อนุมัติ|ผ่าน|approve/.test(t) && !/รอ(ผล|การ|อนุ|พิ)|ยัง|ระหว่าง/.test(t) ? 'approved' : 'pending'
}

export function looseInterest(v) {
  const t = text(v).toLowerCase()
  if (/^(hot|warm|cold)$/.test(t)) return t
  if (!t) return ''
  if (/ไม่สนใจ|เย็น|น้อย|ต่ำ/.test(t)) return 'cold'
  return /ร้อน|สนใจมาก|สูง/.test(t) ? 'hot' : /อุ่น|ปานกลาง/.test(t) ? 'warm' : ''
}

export const looseYes = v => v === true || /^(true|yes|y|ใช่|มี|มีลายเซ็น|เซ็นแล้ว|ลงนามแล้ว|1)$/i.test(text(v))

// ชนิดเอกสาร: ตัวใหญ่/เว้นวรรค/ขีด หรือตอบเป็นชื่อไทยเต็มๆ → รหัสที่ระบบใช้ · ไม่ตรง = ''
export function looseCategory(v, cats) {
  const t = text(v).toLowerCase(), key = t.replace(/[\s-]+/g, '_')
  if (Object.hasOwn(cats, key)) return key
  const flat = s => String(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}/]+/gu, '')
  const hits = t ? Object.keys(cats).filter(k => flat(cats[k].label) === flat(t) || flat(cats[k].label.replace(/\(.*$/, '')) === flat(t)) : []
  return hits.length === 1 ? hits[0] : ''
}

// (v1.0.2809) เบอร์โทร: เลขไทย · +66 · Excel ตัด 0 หน้าทิ้ง · หลายเบอร์ในช่องเดียว (เดิมต่อกันเป็นเบอร์เดียว 20 หลักที่โทรไม่ได้)
// → { phone: เบอร์แรกที่ใช้ได้ (มือถือก่อน), others: เบอร์ที่เหลือ }
export function loosePhones(v) {
  const s = text(v).replace(/(ต่อ|ext\.?|#)\s*\d+/gi, ' ')
  const one = p => {
    let d = p.replace(/\D/g, '')
    if (/^66\d{8,9}$/.test(d)) d = `0${d.slice(2)}`
    else if (/^660\d{8,9}$/.test(d)) d = d.slice(2)
    else if (/^[2-9]\d{8}$/.test(d)) d = `0${d}`
    return d
  }
  const valid = d => /^0\d{8,9}$/.test(d)
  let parts = s.split(/[,/;|\n]|หรือ|และ/).map(one).filter(Boolean)
  if (!parts.some(valid) || parts.some(d => d.length > 13)) parts = s.split(/[,/;|\n\s]+(?=\+?66|0)|หรือ|และ/).map(one).filter(Boolean)
  const good = [...new Set(parts.filter(valid))].sort((a, b) => /^0[689]\d{8}$/.test(b) - /^0[689]\d{8}$/.test(a))
  if (good.length) return { phone: good[0], others: good.slice(1) }
  return { phone: s.replace(/[^\d+]/g, ''), others: [] } // เบอร์ต่างประเทศ/ไม่ครบ → คงไว้ตามเดิม
}
// เบอร์ที่สองไม่หาย — ต่อท้ายหมายเหตุ
export const withSparePhone = (note, others = []) => [String(note || '').trim(), others.length ? `เบอร์สำรอง ${others.join(', ')}` : ''].filter(Boolean).join(' · ')

// (v1.0.2810) ข้อความจาก AI: รายการ → คั่นด้วย ", " · คำบอกว่า "ไม่มีข้อมูล" → ว่าง (เดิมได้ลูกค้าชื่อ "ไม่ระบุ")
const EMPTY = /^(?:-+|–|—|\.+|n\/?a|null|undefined|none|unknown|not (?:specified|available|found)|ไม่ระบุ|ไม่ได้ระบุ|ไม่มีข้อมูล|ไม่พบข้อมูล|ไม่พบ|ไม่ทราบ|ไม่ปรากฏ|ไม่แน่ใจ|\(?ว่าง\)?)$/i
export function looseText(v) {
  if (Array.isArray(v)) return v.map(looseText).filter(Boolean).join(', ')
  if (v && typeof v === 'object') return looseText([v.name, v.model, v.title, v.text, v.label].find(x => typeof x === 'string') ?? '') // [{"name":"S07"}]
  if (v == null) return ''
  const s = String(v).trim()
  return EMPTY.test(s) ? '' : s
}
