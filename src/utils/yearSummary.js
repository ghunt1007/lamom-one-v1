// (v1.0.2428) 🎆 สรุปทั้งปี — ตัวเลขทั้งปีจากใบจองจริง (สูตรเดียวกับหน้าภาพรวม/LAMI: dashStats)
// ปีที่ยังไม่จบ = ถึงวันนี้ และเทียบช่วงเดียวกันของปีก่อน · ฟังก์ชันล้วน ทดสอบได้
import { bookingColor } from './bookingFields.js'
import { rangeStats, salesBoard, statRows, openBookings } from './dashStats.js'
import { modelBoard } from './monthBrief.js'
import { carOf } from './carLabel.js'

export const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const ymOf = (y, i) => `${y}-${String(i + 1).padStart(2, '0')}`
const colorOf = b => bookingColor(b) || 'ไม่ระบุสี'

function addStats(a, b) {
  return { booked: a.booked + b.booked, active: a.active + b.active, withdrawn: a.withdrawn + b.withdrawn, delivered: a.delivered + b.delivered, value: a.value + b.value, margin: a.margin + b.margin }
}

// ปีที่ควรเปิดก่อน: ม.ค. = ปีที่แล้ว (เพิ่งจบ) · นอกนั้น = ปีนี้
export function yearSummaryDefault(today) {
  const y = Number(String(today).slice(0, 4)), m = Number(String(today).slice(5, 7))
  return m === 1 ? y - 1 : y
}

export function yearSummary(bookings = [], year, today) {
  const rows = (bookings || []).filter(b => b && !b.deleted)
  const nowY = Number(String(today).slice(0, 4)), nowM = Number(String(today).slice(5, 7)) - 1, nowD = Number(String(today).slice(8, 10))
  const partial = year === nowY
  const span = year < nowY ? 12 : year === nowY ? nowM + 1 : 0
  const months = Array.from({ length: span }, (_, i) => ymOf(year, i))
  const cur = rangeStats(rows, months)
  // ปีก่อน: ทั้งปี หรือช่วงเดียวกัน (เดือนเต็มก่อนหน้า + เดือนนี้ถึงวันเดียวกัน)
  const pm = Array.from({ length: span }, (_, i) => ymOf(year - 1, i))
  const prev = partial
    ? addStats(rangeStats(rows, pm.slice(0, -1)), rangeStats(rows, pm.slice(-1), nowD))
    : rangeStats(rows, pm)
  const perMonth = Array.from({ length: 12 }, (_, i) => i < span ? { i, ...rangeStats(rows, [ymOf(year, i)]) } : { i, future: true, booked: 0, delivered: 0, withdrawn: 0, value: 0 })
  const best = perMonth.filter(r => !r.future && (r.delivered || r.booked)).sort((a, b) => b.delivered - a.delivered || b.booked - a.booked)[0] || null
  const deliveredValue = statRows(rows, months, 'delivered').reduce((s, b) => s + (Number(b.price) || 0), 0)
  const board = salesBoard(rows, months).filter(r => r.delivered || r.booked)
  // (v1.0.2449) ใบจองของปีนี้ที่ยังไม่ส่งมอบ/ไม่ถอน — ปีจบแล้ว = ยอดยกไปปีถัดไป
  const carryRows = openBookings(rows).filter(b => String(b.bookingDate || '').slice(0, 4) === String(year))
  const cm = {}
  carryRows.forEach(b => { const k = carOf(b) || 'ไม่ระบุรุ่น'; cm[k] = (cm[k] || 0) + 1 })
  const carry = { n: carryRows.length, value: carryRows.reduce((a, b) => a + (Number(b.price) || 0), 0), models: Object.entries(cm).sort((a, b) => b[1] - a[1]).map(([name, n]) => ({ name, n })) }
  return {
    carry,
    year, partial, span, today: partial ? today : '',
    ...cur, deliveredValue,
    prev, hasPrev: !!(prev.booked || prev.delivered),
    perMonth, best,
    board,
    models: modelBoard(rows, months),
    colors: modelBoard(rows, months, undefined, colorOf),
  }
}

const pct = (a, b) => b ? `${a >= b ? '+' : ''}${Math.round((a - b) / b * 100)}%` : ''

// ข้อความสั้นไว้คัดลอกส่งกลุ่ม LINE ทีม
export function yearSummaryText(s, { shop = '', tp = null } = {}) {
  const be = s.year + 543
  const L = [`🎆 สรุปปี ${be}${s.partial ? ' (ถึงวันนี้)' : ''}${shop ? ` — ${shop}` : ''}`,
    `🚗 ส่งมอบ ${s.delivered} คัน${s.hasPrev && s.prev.delivered ? ` (${pct(s.delivered, s.prev.delivered)} จากปี ${be - 1})` : ''}`,
    `📝 จองใหม่ ${s.booked} ใบ${s.withdrawn ? ` · ถอน ${s.withdrawn}` : ''}`]
  if (tp) L.push(`🎯 เป้าปี ${be}: ${tp.done}/${tp.total} คัน (${tp.pct}%)${tp.done >= tp.total ? ' ถึงเป้าแล้ว 🎉' : ` · ขาดอีก ${tp.left} คัน`}`)
  if (s.carry?.n) L.push(`📦 จองปีนี้ยังรอส่งมอบ ${s.carry.n} คัน${s.partial ? '' : ` (ยกไปปี ${be + 1})`}`)
  if (s.best) L.push(`🏅 เดือนที่ขายดีสุด: ${TH_M[s.best.i]} — ส่งมอบ ${s.best.delivered} คัน`)
  if (s.board.length) L.push('🏆 เซลส์', ...s.board.slice(0, 5).map((r, i) => `${i + 1}. ${r.name} — ส่งมอบ ${r.delivered} · จอง ${r.booked}`))
  if (s.models.length) L.push('🚘 รุ่นขายดี', ...s.models.slice(0, 3).map((r, i) => `${i + 1}. ${r.name} — จอง ${r.booked} · ส่งมอบ ${r.delivered}`))
  L.push(s.partial ? '💪 สู้ต่อจนจบปีครับ' : `🙏 ขอบคุณทีมทุกคนครับ — ปี ${be + 1} ไปด้วยกันต่อ`)
  return L.join('\n')
}

/** (v1.0.3325) แผนสะสมถึงวันนี้: เดือนที่จบแล้วเต็มเดือน + เดือนนี้ตามจำนวนวัน (เดิมนับแผนเต็มเดือนตั้งแต่วันที่ 1 จึงขึ้นตามหลังทุกต้นเดือน) */
export function planToDate(units = [], span = 12, today = '') {
  const n = i => Number(units[i]) || 0, m = Number(String(today).slice(5, 7)), full = units.slice(0, span).reduce((a, _, i) => a + n(i), 0)
  if (!today || m !== span) return full
  const dim = new Date(Date.UTC(Number(String(today).slice(0, 4)), m, 0)).getUTCDate()
  return Math.round(full - n(m - 1) * (1 - Number(String(today).slice(8, 10)) / dim))
}

// (v1.0.2430) เทียบเป้าทั้งปี (sales_budgets: units[12] คัน, targets[12] บาท) — ไม่มีเป้าคัน = null
export function yearTargetProgress(doc, s) {
  const units = Array.isArray(doc?.units) ? doc.units.map(v => Number(v) || 0) : []
  const total = units.reduce((a, v) => a + v, 0)
  if (!total) return null
  const toDate = planToDate(units, s.span, s.today)
  return { total, toDate, done: s.delivered, pct: Math.round(s.delivered / total * 100), left: Math.max(0, total - s.delivered), ahead: s.delivered - toDate }
}
