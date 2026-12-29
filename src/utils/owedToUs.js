// (v1.0.3355) เงินที่คนอื่นค้างร้านทั้งหมดนอกจากลูกหนี้ที่จดเอง: เดิมกระจายอยู่ 5 หน้า ไม่มีที่ไหนบอกยอดรวม
// null = อ่านข้อมูลชุดนั้นไม่ได้ ข้ามไป ไม่แสดงเป็นศูนย์ · ไฟล์ล้วน
import { isOpenInvoice, invoiceLeft } from './cashierFlow.js'
import { finPayWaiting } from './finPayDoc.js'
import { commOwed } from './commOwed.js'
import { claimBook } from './claimBook.js'
import { claimWait } from './warrantyMoney.js'
import { warrantyClaimValue } from './warrantyClaimDoc.js'

const gap = (a, b) => (a && a < b ? Math.round((Date.parse(b) - Date.parse(a)) / 864e5) : 0)
const sum = (l, f) => l.reduce((a, x) => a + f(x), 0)

/** → { rows: [{ key, icon, label, n, unit, sum, days, late, link }], total } ค้างนานสุดก่อน */
export function owedToUs({ invoices, bookings, policies, programs, claims, laborRate = 0 } = {}, today = '') {
  const rows = []
  const add = (key, icon, label, unit, n, total, days, late, link) => { if (n && total > 0) rows.push({ key, icon, label, unit, n, sum: Math.round(total * 100) / 100, days, late: days > late, link }) }
  if (invoices) {
    const l = invoices.filter(isOpenInvoice).filter(i => invoiceLeft(i) > 0)
    add('invoice', '🧾', 'ใบแจ้งหนี้ที่ลูกค้ายังไม่จ่าย', 'ใบ', l.length, sum(l, invoiceLeft), Math.max(0, ...l.map(i => gap(i.dueDate, today))), 0, '/finance/invoice')
  }
  if (bookings) {
    const f = finPayWaiting(bookings, today)
    add('car', '🏦', 'ค่ารถที่ไฟแนนซ์ยังไม่โอน', 'คัน', f.length, sum(f, x => Number(x.b.financeAmount)), f[0]?.days || 0, 7, '/finance')
    const c = commOwed({ bookings, policies: policies || [] }, today)
    add('comm', '🧾', 'ค่าคอมจากไฟแนนซ์และประกัน', 'รายการ', sum(c, g => g.rows.length), sum(c, g => g.sum), c[0]?.days || 0, 45, '/finance')
    if (programs) { const p = claimBook(programs, bookings, today); add('promo', '🏭', 'เงินแคมเปญที่ค่ายต้องคืน', 'คัน', p.cars, p.amount, p.oldest, 60, '/crm/programs') }
  }
  if (claims) {
    const w = claims.filter(c => c && !c.deleted && ['submitted', 'approved'].includes(c.status))
    add('warranty', '🛡️', 'เคลมรับประกันกับค่าย', 'เรื่อง', w.length, sum(w, c => warrantyClaimValue(c, laborRate)), Math.max(0, ...w.map(c => claimWait(c, today) || 0)), 30, '/service/warranty-claim')
  }
  return { rows: rows.sort((a, b) => b.late - a.late || b.sum - a.sum), total: sum(rows, r => r.sum) }
}

/** นัดจ่ายแล้วไม่จ่ายกี่ครั้ง (ไม่มีเงินเข้าตั้งแต่วันที่นัดคุยจนถึงวันที่สัญญา) */
export function brokenPromises(d, today = '') {
  const pays = (d?.payments || []).map(p => String(p.date || '').slice(0, 10))
  return (d?.contactLog || []).filter(l => l?.promise && l.promise < today && !pays.some(p => p >= String(l.date || '') && p <= l.promise)).length
}
