import { it, expect } from 'vitest'
import { reportAsk, reportText, reportPath } from './reportAsk.js'
import { subjectRows, spanRange, isUsable } from './reportMaker.js'
const ok = (q, subject, by, span, num) => { const m = reportAsk(q); expect(m, q).toMatchObject({ subject, by, span }); expect(m.nums[0], q).toBe(num); expect(isUsable(m)).toBe(true) }
it('ถามแยกตามอะไรก็ได้', () => {
  ok('ยอดขายแยกตามรุ่นปีนี้', 'sold', 'car', 'year', 'n'); ok('ลูกค้าแยกตามจังหวัด', 'lead', 'province', 'q', 'n'); ok('ใบจองแยกตามสี 3 เดือน', 'booking', 'color', 'q', 'n')
  ok('ถอนจองแยกตามเซลส์เดือนที่แล้ว', 'booking', 'salesName', 'last', 'gone'); ok('รายได้งานซ่อมแยกตามช่างครับ', 'service', 'techName', 'q', 'money'); ok('ลูกค้าแยกเซลส์เดือนนี้', 'lead', 'assignedTo', 'month', 'n')
  ok('ยอดจองรายเดือน', 'booking', 'month', 'year', 'n'); ok('กำไรแยกตามยี่ห้อ', 'sold', 'brand', 'q', 'profit')
})
it('ไม่แย่งเรื่องอื่น', () => { for (const q of ['ผ่อนรายเดือนเท่าไหร่', 'ยอดขายรายเดือน', 'แยกตามรุ่น', 'ยอดขายแยกตามรุ่นปีที่แล้ว', 'เป้าขายแยกตามเซลส์', 'รถว่างแยกตามสี', 'จองรถใช้เงินเท่าไหร่']) expect(reportAsk(q), q).toBeNull() })
it('ข้อความ: เรียงมากไปน้อย ไม่ไล่คนที่ไม่มีถอนจอง', () => {
  const m = reportAsk('ถอนจองแยกตามเซลส์เดือนนี้'), rows = subjectRows('booking', { bookings: [{ status: 'ถอนจอง', salesName: 'วิภา', bookingDate: '2026-12-03' }, { status: 'รอรถ', salesName: 'กมล', bookingDate: '2026-12-04' }] })
  expect(reportText(rows, m, '2026-12-29')).toBe('📝 ถอนจอง แยกตามเซลส์ (เดือนนี้)\n1. วิภา — 1 ใบ · จองทั้งหมด 1 ใบ\nรวม 1 ใบ · จองทั้งหมด 2 ใบ')
  expect(reportPath(m)).toBe('/analytics/report-builder?s=booking&b=salesName&n=gone,n&t=month')
})
it('ช่วงเวลาข้ามปี', () => { expect(spanRange('last', '2027-01-05')).toEqual({ from: '2026-12-01', to: '2026-12-31' }); expect(spanRange('q', '2027-01-05').from).toBe('2026-11-01') })
