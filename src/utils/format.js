// Formatting utilities

// แปลงค่าวันที่ (Firestore Timestamp object, ISO string, หรือ Date) ให้เป็น Date object เสมอ (หรือ null) —
// ใช้แทนการเรียก new Date(x.createdAt) ตรงๆ ซึ่ง Date constructor ไม่รู้จัก Timestamp object จะได้
// Invalid Date เงียบๆ (ไม่ throw) การเปรียบเทียบ/คำนวณกับ Invalid Date ได้ false/NaN เสมอ — บั๊กที่ไม่พัง
// แต่ตรรกะผิดเงียบๆ ตรวจไม่เจอง่ายเท่า TypeError ตรงๆ
export function toDate(v) {
  if (!v) return null
  if (v?.toDate) return v.toDate()  // Firestore Timestamp
  if (typeof v?.seconds === 'number') return new Date(v.seconds * 1000)  // Timestamp ที่ผ่าน JSON/cache มาแล้ว
  const d = new Date(v)
  return isNaN(d.getTime()) ? null : d
}

// (v1.0.2392) สร้างตัวจัดรูปแบบวันที่ครั้งเดียวแล้วใช้ซ้ำ — new Intl.DateTimeFormat ทุกครั้งช้ามาก
// (หน้าลูกค้า 800 รายเสียเวลา ~180ms แค่สร้างตัวนี้ซ้ำๆ)
let _ymd, _hm
const BKK_YMD = () => _ymd || (_ymd = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok', year: 'numeric', month: '2-digit', day: '2-digit' }))
const BKK_HM = () => _hm || (_hm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Bangkok', hour: '2-digit', minute: '2-digit', hour12: false }))

// วันที่ "วันนี้" ตามเวลาไทย (Asia/Bangkok) จริงๆ ไม่ผูกกับ timezone ของเครื่อง/เบราว์เซอร์ผู้ใช้ — ต่างจาก
// new Date().toISOString().slice(0,10) ที่คืนวันที่ตาม UTC เสมอ (พบว่าผิดไป 1 วันทุกครั้งที่เวลาไทยยังไม่ถึง
// 07:00 น. เพราะเที่ยงคืน UTC ตรงกับเวลาไทย 07:00 น. — กระทบข้อมูลลงเวลาเข้างานกะเช้าโดยตรง) ก็ต่างจาก
// new Date().getFullYear()/getMonth()/getDate() ที่ผูกกับ timezone ที่ตั้งไว้ในเครื่อง (ผิดได้ถ้าเครื่อง/
// คีออสก์ตั้ง timezone ผิดเป็นโซนอื่น) ฟังก์ชันนี้คำนวณวันที่ตามเวลาไทยจริงเสมอ ไม่ว่าเครื่องจะตั้งอะไรไว้
export function todayBangkok() {
  return BKK_YMD().format(new Date())
}

// เดือนปัจจุบันตามเวลาไทย 'YYYY-MM' (+offset เดือน เช่น -1 = เดือนก่อน) — คำนวณจากปี/เดือนตรงๆ
// ไม่ผ่าน toISOString() ที่เป็น UTC (วันที่ 1 ก่อน 07:00 ได้เดือนก่อน, new Date(y,m,1) ในไทยได้เดือนก่อนหน้าเสมอ)
export function monthBangkok(offset = 0, today = todayBangkok()) {
  const [y, m] = today.split('-').map(Number)
  const t = y * 12 + (m - 1) + offset
  return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`
}

// เวลาปัจจุบัน (HH:MM) ตามเวลาไทยจริง — ใช้เทียบเวลาเข้างาน/สายได้ถูกต้องแม้เครื่อง/คีออสก์จะตั้ง timezone
// ผิด (เช่น VM ที่ default เป็น UTC) ยกเว้นกรณีนาฬิกาเครื่องเดินผิดจริง (ไม่ใช่แค่ timezone) ซึ่งแก้ที่ฝั่ง
// client ไม่ได้อยู่ดี
export function nowBangkokTime() {
  return BKK_HM().format(new Date())
}

// แปลงค่าวันที่ (Firestore Timestamp object, ISO string, หรือ Date) ให้เป็น 'YYYY-MM-DD' เสมอ — ใช้แทนการ
// เรียก .slice(0,10) ตรงๆ กับ field อย่าง createdAt/updatedAt ซึ่ง createDoc()/updateDocData() เขียนเป็น
// Firestore serverTimestamp() object เสมอ ไม่ใช่ string การเรียก .slice() ตรงๆ จะพัง (TypeError) ทันทีที่
// เอกสารนั้นมีอยู่จริง — บั๊กคลาสนี้เจอซ้ำหลายจุดทั่วระบบเพราะ collection ส่วนใหญ่ไม่มีข้อมูลจริงมาก่อน
// (v1.0.979) ตัดวันตามเวลาไทย ไม่ใช่ UTC — เดิมรายการที่บันทึกตอน 00:00–06:59 น. ถูกนับเป็นของ "เมื่อวาน"
// (ไทยไม่มีเวลาออมแสง จึงบวก 7 ชม. ได้ตรงๆ) · ค่าที่เป็นวันที่ล้วน 'YYYY-MM-DD' ได้วันเดิมเสมอ
export function toDateStr(v) {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  const d = toDate(v)
  return d ? new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10) : ''
}

// (v1.0.1029) ทั้งโปรแกรมแสดงวันที่แบบ DD/MM/YYYY เท่านั้น และเวลาแบบ 24 ชม. (HH:MM ไม่มี AM/PM) ตามที่เจ้าของกำหนด
// ปี: พ.ศ. (ค่าเริ่มต้น) หรือ ค.ศ. — เลือกได้ในหน้าต่าง "ปรับหน้าตา" (setDateEra) · ตัดวันตามเวลาไทยเสมอ
let ERA = 'be'
export function setDateEra(e) { ERA = e === 'ce' ? 'ce' : 'be' }
export function getDateEra() { return ERA }
const yearOut = y => (ERA === 'ce' ? y : y + 543)

// 'YYYY-MM-DD' (ค.ศ.) → 'DD/MM/YYYY' (ปีตามที่ตั้งไว้) · ค่าอื่นที่เป็นวันที่ได้ก็รับ (Timestamp/Date/ISO)
export function dmy(v) {
  const s = ymdBangkok(v)
  const m = s && s.match(/^(\d{4})-(\d{2})-(\d{2})$/)
  return m ? `${m[3]}/${m[2]}/${yearOut(+m[1])}` : ''
}

// 'DD/MM' ไม่มีปี — ใช้ในที่แคบมาก (ปฏิทิน/กราฟ) ที่ปีชัดเจนอยู่แล้ว
export function dm(v) {
  const s = ymdBangkok(v)
  return s ? `${s.slice(8, 10)}/${s.slice(5, 7)}` : ''
}

// เวลา 'HH:MM' แบบ 24 ชม. ตามเวลาไทย (seconds: true → 'HH:MM:SS')
export function hm(v, seconds = false) {
  const d = v == null ? new Date() : toDate(v)
  if (!d) return ''
  const t = new Date(d.getTime() + 7 * 3600e3).toISOString()
  return seconds ? t.slice(11, 19) : t.slice(11, 16)
}

export function formatDate(dateStr) {
  if (!dateStr) return '-'
  return dmy(dateStr) || '-'
}

export function formatDateTime(dateStr) {
  if (!dateStr) return '-'
  const d = toDate(dateStr)
  if (!d) return '-'
  return `${dmy(d)} ${hm(d)}`
}

export function timeAgo(dateStr) {
  if (!dateStr) return '-'
  // Handle Firestore Timestamp objects (have .toDate()) and ISO strings
  const date = dateStr?.toDate ? dateStr.toDate() : new Date(dateStr)
  const diff = Date.now() - date.getTime()
  if (isNaN(diff)) return '-'
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'เมื่อกี้'
  if (m < 60) return `${m} นาทีที่แล้ว`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} ชั่วโมงที่แล้ว`
  const day = Math.floor(h / 24)
  if (day < 7) return `${day} วันที่แล้ว`
  return formatDate(dateStr?.toDate ? dateStr.toDate().toISOString() : dateStr)
}

export function formatPhone(phone) {
  if (!phone) return '-'
  const p = phone.replace(/\D/g, '')
  if (p.length === 10) return `${p.slice(0,3)}-${p.slice(3,6)}-${p.slice(6)}`
  return phone
}

export function formatCurrency(num) {
  if (num == null || num === '') return '-'
  const n = Number(num)
  if (Number.isNaN(n)) return '-' // ข้อมูลไม่ครบ → ขีด ดีกว่าโชว์ ฿NaN
  // ติดลบ: เครื่องหมายลบอยู่หน้า ฿ (−฿4,604,000) ไม่ใช่ ฿-4,604,000
  const v = Math.round(Math.abs(n) * 100) / 100 // มีเศษสตางค์ให้ครบ 2 ตำแหน่ง (฿1,036,448.60)
  return (n < 0 ? '-฿' : '฿') + v.toLocaleString('th-TH', v % 1 ? { minimumFractionDigits: 2 } : {})
}

export function formatNumber(num, decimals) {
  if (num == null || num === '') return '-'
  const n = Number(num)
  if (Number.isNaN(n)) return '-'
  return decimals != null ? n.toFixed(decimals) : n.toLocaleString('th-TH')
}

export function initials(firstName, lastName) {
  return ((firstName?.[0] || '') + (lastName?.[0] || '')).toUpperCase() || 'U'
}

export function fullName(obj) {
  return [obj?.firstName, obj?.lastName].filter(Boolean).join(' ') || '-'
}

function pad(n) { return String(n).padStart(2, '0') }

// วันที่ (เวลาไทย) บวก/ลบ n วันจากวันนี้ → 'YYYY-MM-DD' — ใช้ร่วมกันทุกหน้า (เดิมเขียนซ้ำ 58 ไฟล์)
export function addDaysBangkok(n) {
  const [y, m, d] = todayBangkok().split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10)
}

// วันที่ (ตามเวลาไทย) ของค่าใดๆ → 'YYYY-MM-DD' หรือ '' — 'YYYY-MM-DD' ล้วนคืนตัวเดิม (ไม่เลื่อนวัน)
export function ymdBangkok(v) {
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return v
  const d = toDate(v)
  return d ? BKK_YMD().format(d) : ''
}

// อีกกี่วันถึงวันนั้น (นับเป็น "วัน" ตามปฏิทินไทย: พรุ่งนี้ = 1, วันนี้ = 0, เมื่อวาน = -1) — คืน NaN ถ้าวันที่ผิด
// (เดิมแต่ละหน้าใช้ (new Date(x) - new Date()) / 86400000 ซึ่งนับตามชั่วโมง เลยเพี้ยน 1 วันช่วงหัวค่ำ/เช้ามืด)
export function daysFromToday(v, today = todayBangkok()) {
  const s = ymdBangkok(v)
  if (!s) return NaN
  const [y, m, d] = s.split('-').map(Number)
  const [ty, tm, td] = today.split('-').map(Number)
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86400000)
}

// (v1.0.1345) อยู่ใน "เดือนนี้" ตามปฏิทินไทยไหม — รับได้ทั้ง 'YYYY-MM-DD', ISO, Date, Firestore Timestamp
// ใช้กับการ์ดตัวเลข "...เดือนนี้" ที่เดิมรวมยอดทุกเดือน
export function isMonthBangkok(v, ym = monthBangkok()) {
  if (!v) return false
  return ymdBangkok(v).slice(0, 7) === ym
}

// (v1.0.3259) 7 วันของสัปดาห์ (จันทร์–อาทิตย์) ที่มีวันนั้นอยู่ · weekOffset 1 = สัปดาห์ถัดไป
// (เดิมบางหน้าใช้ getDay()+1 ทำให้วันอาทิตย์กระโดดไปสัปดาห์หน้า และช่วงก่อน 07:00 น. วันเลื่อนไป 1 วัน)
export function weekDatesOf(ymd = todayBangkok(), weekOffset = 0) {
  const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number)
  const back = (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7
  return Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(y, m - 1, d - back + weekOffset * 7 + i)).toISOString().slice(0, 10))
}

// (v1.0.3033) ป้ายงวดที่เก็บเป็นปี ค.ศ. (เช่น "Q1 2026", "ประจำปี 2025", "2026-Q1") → แสดงเป็น พ.ศ. (ค่าที่บันทึกไม่เปลี่ยน)
export const beYears = s => String(s ?? '').replace(/(^|[^\d])(20\d{2})(?!\d)/g, (_, a, y) => a + (Number(y) + 543))
