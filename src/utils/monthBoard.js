// (v1.0.3249) ตัวเลขสรุปเดือนของจอทีวี — นิยามเดียวกับรายงาน LINE 18:00 และแดชบอร์ด
// จองใหม่ = จองเดือนนี้ ไม่นับใบที่ถอน · ส่งมอบ = ส่งมอบ/ตัดตัวเลขในเดือนนี้ (ตามวันตัดตัวเลข)
// รอส่งมอบ/รอไฟแนนซ์ = ยอดค้างจริงทั้งหมดตอนนี้ (ไม่ใช่แค่ใบที่จองเดือนนี้) · ถอนจอง = ถอนในเดือนนี้ (วันถอนจริง)
import { isCancelled, deliveredMonth, cancelledMonth } from './bookingStatus.js'

export function monthBoardCounts(bookings = [], ym = '') {
  const live = (bookings || []).filter(b => b && !b.deleted)
  return {
    booked: live.filter(b => String(b.bookingDate || '').startsWith(ym) && !isCancelled(b)).length,
    delivered: live.filter(b => deliveredMonth(b) === ym).length,
    pendingDelivery: live.filter(b => b.status === 'รอส่งมอบ' || b.status === 'ตัดตัวเลขรอส่งมอบ').length, // ตัดแล้วแต่รถยังไม่ถึงมือลูกค้า
    waitingFinance: live.filter(b => b.status === 'รอผลไฟแนนซ์').length,
    withdrawn: live.filter(b => cancelledMonth(b) === ym).length,
  }
}
