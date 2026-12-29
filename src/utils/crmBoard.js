// (v1.0.3311) ตัวเลขบนหน้าภาพรวมงานขาย ใช้นิยามเดียวกับหน้าหลัก (เดิมรวมยอดทุกปีและนับใบจองที่ยังไม่ส่งมอบเป็นยอดขาย)
import { toDate } from './format.js'
const open = c => c && !c.deleted && !c.isLost && ['lead', 'pp'].includes(c.stage)
export function crmBoard(customers = [], sales = [], today = '') {
  const ym = today.slice(0, 7), sold = sales.filter(s => s.delivered && String(s.soldDate || '').startsWith(ym))
  return {
    active: customers.filter(open).length, hot: customers.filter(c => open(c) && c.temperature === 'hot').length,
    booked: sales.filter(s => String(s.bookingDate || '').startsWith(ym)).length, sold: sold.length, value: sold.reduce((a, s) => a + (Number(s.salePrice) || 0), 0),
  }
}
/** ลูกค้า Hot ที่ไม่ได้คุยเกิน 3 วัน: นับจากติดต่อล่าสุดจริง ไม่เคยติดต่อ = นับจากวันที่เพิ่ม */
export function hotQuiet(customers = [], now = Date.now(), days = 3) {
  return customers.filter(c => { if (!open(c) || c.temperature !== 'hot') return false; const d = toDate(c.lastContactAt) || toDate(c.createdAt); return d && now - d.getTime() >= days * 864e5 })
}
