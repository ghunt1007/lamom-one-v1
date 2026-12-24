import { paidTotal } from './paySlips.js'
import { FIN_PASSED_STATUSES } from './finance.js'
// (v1.0.1010) งานฝ่ายการเงินที่ค้าง — ใช้ร่วมกันทั้งหน้าภาพรวมการเงิน และข้อความเตือน 09:00 (workers/daily-report.js)
// นิยามเดียวกับหน้า /finance/refund: เซลส์แจ้งตรวจยอดโอนแล้วรออยู่ · ถอนจองแล้วยังไม่คืนเงินจอง
const DAY = 86400000
export const depositOf = b => Number(b?.bookingDeposit) || Number(b?.down) || 0
// (v1.0.2849) ยอดที่ต้องคืน: ยอดที่ระบุไว้ > เงินที่การเงินยืนยันรับรวมทุกสลิป/เงินจอง > ดาวน์ในใบ (ถอนจองจาก Sheet ไม่มีช่องยอดคืน)
export const refundDue = b => Number(b?.refundAmount) || paidTotal(b) || depositOf(b)
// (v1.0.1501) สถานะคืนเงินจองของใบที่ถอน — ใช้ทุกที่ (หน้าคืนเงิน ใบจอง LAMI รายงาน 09:00)
// Sheet มีคอลัมน์ "คืนเงินจอง" (Y = คืนแล้ว) → ถือว่าคืนแล้วแม้ในแอปยังไม่ได้กด "โอนคืนลูกค้าแล้ว"
export function refundStatusOf(b) {
  if (!b) return 'ไม่ต้องคืน'
  if (b.refundStatus === 'คืนเงินแล้ว' || String(b.depositRefunded || '').trim().toUpperCase() === 'Y') return 'คืนเงินแล้ว'
  if (b.refundStatus) return b.refundStatus
  return depositOf(b) > 0 && !b.rightsOnly ? 'รอคืนเงิน' : 'ไม่ต้องคืน'
}
// "ส่งเอกสารคืนจอง" (Sheet) — Y หรือมีวันที่ส่ง = ส่งแล้ว
export const refundDocsSent = b => String(b?.refundDocsSent || '').trim().toUpperCase() === 'Y' || /^\d{4}-\d{2}-\d{2}/.test(String(b?.refundDocsDate || ''))

export function financeQueue(bookings = [], today) {
  const live = bookings.filter(b => b && !b.deleted)
  const verify = live.filter(b => b.paymentVerifyStatus === 'รอการเงินยืนยัน')
  const refund = live.filter(b => b.status === 'ถอนจอง' && refundStatusOf(b) === 'รอคืนเงิน')
  const t0 = Date.parse(today + 'T00:00:00Z')
  const oldestDays = verify.reduce((m, b) => {
    const at = b.paymentVerifyRequestedAt ? Date.parse(String(b.paymentVerifyRequestedAt).slice(0, 10) + 'T00:00:00Z') : NaN
    return Number.isFinite(at) ? Math.max(m, Math.floor((t0 - at) / DAY)) : m
  }, 0)
  const refundAmt = refund.reduce((s, b) => s + (refundDue(b)), 0)
  const noDocs = refund.filter(b => !refundDocsSent(b)).length
  return { verify, refund, oldestDays, refundAmt, noDocs, total: verify.length + refund.length }
}

// (v1.0.1295) คำสั่ง LINE "ไฟแนนซ์" — ใบจองที่ยังเปิดอยู่และไฟแนนซ์ยังไม่จบ (รอส่ง/รอผล/รอโยกหัว/รอเซ็น) เรียงยื่นนานสุดก่อน
// mine(b) = ใบจองของคนถาม (เซลส์: ของตัวเอง / เจ้าของ: ทั้งหมด) · วันที่รอนับจาก submitDate (ไม่มี = ไม่บอกจำนวนวัน ไม่เดา)
export const FIN_WAIT_STATUSES = ['รอส่ง', 'รอผล', 'รอโยกหัว', 'รอเซ็นต์', 'รอเซ็นสัญญา']
// สถานะใบจองที่เลยขั้นไฟแนนซ์แล้ว (รอรถ/รอส่งมอบ ฯลฯ) = ผ่านแล้วแม้ช่องสถานะไฟแนนซ์ค้าง — เกณฑ์เดียวกับ finPassPatch
const CLOSED = ['ถอนจอง', 'ยกเลิก', 'ซื้อสดรอเบิกรถ', ...FIN_PASSED_STATUSES]
export function financeWaitList(bookings = [], today, mine = () => true) {
  const t0 = Date.parse(today + 'T00:00:00Z')
  const days = b => { const at = Date.parse(String(b.submitDate || '').slice(0, 10) + 'T00:00:00Z'); return Number.isFinite(at) ? Math.max(0, Math.floor((t0 - at) / DAY)) : null }
  return (bookings || []).filter(b => b && !b.deleted && !CLOSED.includes(b.status) && FIN_WAIT_STATUSES.includes(b.finStatus) && mine(b))
    .map(b => ({ b, d: days(b) })).sort((x, y) => (y.d ?? -1) - (x.d ?? -1))
}
export function financeWaitAnswer(bookings = [], today, { mine = () => true, max = 10 } = {}) {
  const list = financeWaitList(bookings, today, mine)
  if (!list.length) return '✅ ไม่มีใบจองที่รอไฟแนนซ์'
  const by = {}
  list.forEach(({ b }) => { by[b.finStatus] = (by[b.finStatus] || 0) + 1 })
  const lines = [`🏦 รอไฟแนนซ์ ${list.length} ใบ — ${FIN_WAIT_STATUSES.filter(s => by[s]).map(s => `${s} ${by[s]}`).join(' · ')}`]
  for (const { b, d } of list.slice(0, max)) {
    lines.push([`• ${String(b.custName || '').trim() || 'ไม่ระบุชื่อ'}`, String(b.model || '').trim(), String(b.financeCo || '').trim(), b.finStatus, d != null ? `ยื่นมา ${d} วัน` : ''].filter(Boolean).join(' · '))
  }
  if (list.length > max) lines.push(`…และอีก ${list.length - max} ใบ ดูทั้งหมดในหน้าใบจอง`)
  return lines.join('\n')
}

// (v1.0.1623) คำสั่ง LINE "ไฟแนนซ์ไม่ผ่าน" — ใบจองที่ยังเปิดอยู่และไฟแนนซ์ปฏิเสธ (ต้องยื่นเจ้าอื่น/ปรับดาวน์/คุยลูกค้า)
export function financeFailAnswer(bookings = [], { mine = () => true, max = 10, showSeller = false } = {}) {
  const list = (bookings || []).filter(b => b && !b.deleted && !CLOSED.includes(b.status) && b.finStatus === 'ไม่ผ่าน' && mine(b))
  if (!list.length) return '✅ ไม่มีใบจองที่ไฟแนนซ์ไม่ผ่าน'
  const lines = [`⛔ ไฟแนนซ์ไม่ผ่าน ${list.length} ใบ (ใบจองยังเปิดอยู่)`]
  for (const b of list.slice(0, max)) {
    lines.push([`• ${String(b.custName || '').trim() || 'ไม่ระบุชื่อ'}`, String(b.model || '').trim(), String(b.financeCo || '').trim(), showSeller ? (String(b.salesName || '').trim() ? `👤 ${String(b.salesName).trim()}` : '') : ''].filter(Boolean).join(' · '))
  }
  if (list.length > max) lines.push(`…และอีก ${list.length - max} ใบ ดูทั้งหมดในหน้าใบจอง`)
  lines.push('💡 ลองยื่นไฟแนนซ์เจ้าอื่น เพิ่มคนค้ำ หรือปรับเงินดาวน์ แล้วอัปเดตสถานะในใบจอง')
  return lines.join('\n')
}

// (v1.0.2982) ใบยื่นที่ไม่ผ่านใน 30 วัน แต่ยังไม่มีใบจอง หรือใบจองยังไม่ลงผล (เดิมคำถาม "ใครไฟแนนซ์ไม่ผ่าน" ตอบว่าไม่มี ทั้งที่มี)
// ไม่นับคนที่มีใบยื่นอื่นกำลังรอผลหรือผ่านแล้ว · คนละ 1 บรรทัด (ใบล่าสุด)
export function failedAppsLines(apps = [], bookings = [], { mine = () => true, max = 10, showSeller = false, today = '' } = {}) {
  const live = (apps || []).filter(a => a && !a.deleted), tel = v => String(v || '').replace(/\D/g, '').slice(-9)
  const day = a => String(a.rejectedDate || a.submittedDate || '').slice(0, 10), from = new Date(Date.parse(today) - 30 * 864e5).toISOString().slice(0, 10)
  const same = (a, b) => (a.customerId && a.customerId === b.customerId) || (tel(a.phone).length === 9 && tel(a.phone) === tel(b.phone)) || (!!String(a.custName || '').trim() && String(a.custName).trim() === String(b.custName || '').trim())
  const rows = []
  for (const a of live.filter(x => x.status === 'rejected' && day(x) >= from && mine(x)).sort((x, y) => day(y).localeCompare(day(x)))) {
    if (rows.some(r => same(r, a)) || live.some(x => ['draft', 'submitted', 'pending', 'approved'].includes(x.status) && same(x, a))) continue
    // มีใบจองแล้ว: ข้ามเมื่อรับรถแล้ว/ผลในใบจองสรุปแล้ว/กำลังยื่นแบงก์อื่น — ใบจองที่ยังไม่อัปเดตผลต้องโชว์
    const settled = b => b.status === 'ส่งมอบแล้ว' || CLOSED.includes(b.status) || (b.finStatus && !['รอส่ง', 'รอผล'].includes(b.finStatus)) || (b.financeCo && a.bank && b.financeCo !== a.bank)
    if ((bookings || []).some(b => b && !b.deleted && b.status !== 'ถอนจอง' && settled(b) && ((a.bookingId && b.id === a.bookingId) || (same(a, b) && String(b.bookingDate || '9').slice(0, 10) >= from)))) continue
    rows.push(a)
  }
  if (!rows.length) return []
  return [`⛔ ใบยื่นไฟแนนซ์ที่ไม่ผ่านใน 30 วัน ${rows.length} ราย (ยังไม่ได้ลงผลในใบจอง หรือยังไม่จอง)`, ...rows.slice(0, max).map(a => [`• ${String(a.custName || '').trim() || 'ไม่ระบุชื่อ'}`, a.vehicle, a.bank, showSeller && a.salesperson ? `👤 ${a.salesperson}` : ''].filter(Boolean).join(' · ')), ...(rows.length > max ? [`…และอีก ${rows.length - max} ราย`] : []), '💡 ลองยื่นแบงก์อื่น หาคนค้ำ หรือเพิ่มดาวน์']
}

// (v1.0.1634/1635) บรรทัดไฟแนนซ์ของใบจอง 1 ใบ — ใช้ร่วมใน LAMI สรุปลูกค้า และ LINE "หา" · ไม่มีข้อมูล = ''
const isD = d => /^\d{4}-\d{2}-\d{2}/.test(String(d || ''))
const dmyD = d => { const [y, m, x] = String(d).slice(0, 10).split('-'); return `${x}/${m}/${+y + 543}` }
export function bookingFinanceLine(b) {
  if (!b) return ''
  const co = String(b.financeCo || '').trim(), fs = String(b.finStatus || '').trim()
  if (/สด/.test(co + fs)) return '💵 ซื้อสด'
  if (!co && !fs) return ''
  return `🏦 ไฟแนนซ์${co && co !== '-' ? ' ' + co : ''}${fs ? ' · ' + (fs === 'ผ่าน' ? '✅ ผ่านแล้ว' : fs === 'ไม่ผ่าน' ? '⛔ ไม่ผ่าน' : fs) : ''}${isD(b.submitDate) ? ' · ยื่น ' + dmyD(b.submitDate) : ''}${isD(b.approveDate) ? ' · อนุมัติ ' + dmyD(b.approveDate) : ''}${b.contractNo ? ' · สัญญา ' + b.contractNo : ''}${isD(b.firstDueDate) ? ' · งวดแรก ' + dmyD(b.firstDueDate) : ''}`
}
