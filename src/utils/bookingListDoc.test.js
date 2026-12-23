import { describe, it, expect } from 'vitest'
import { cleanBookingRows, bookingListCheck, bookingListLines, missingBookingsText, docRowClosed } from './bookingListDoc.js'
import { parseDocReply, defaultSavePlan, NO_KB_CATEGORIES } from './docReader.js'
const V1 = 'LS6A2E0F1SA000001', V2 = 'LS6A2E0F1SA000002'
const bk = [
  { id: 'a', bookingNo: 'BK-001', custName: 'นาย สมชาย ทดสอบ', phone: '0890000001', model: 'DEEPAL S05 MAX', status: 'รอรถ', price: 899000 },
  { id: 'b', bookingNo: 'BK-002', custName: 'มานี ทดสอบ', phone: '0890000002', model: 'S07', status: 'รอรถ', vin: V2, deliveryDate: '2026-12-28' },
  { id: 'c', bookingNo: 'BK-003', custName: 'วิชัย ทดสอบ', phone: '0890000003', model: 'S07', status: 'ถอนจอง' },
]
const chk = rows => bookingListCheck(cleanBookingRows(rows), bk)
describe('รายการจองหลายคัน เทียบกับใบจองในแอป', () => {
  it('จับคู่ด้วยเลขใบจอง/เบอร์/ชื่อ แล้วเติมเฉพาะช่องที่ว่าง', () => {
    const r = chk([{ bookingNo: 'bk001', vin: V1, delivery: '2026-12-30', price: '899,000', model: 'S05' }, { custName: 'น.ส. มานี ทดสอบ', model: 'S07' }])
    expect(r.rows.map(x => x.state)).toEqual(['fill', 'same'])
    expect(r.fills[0].fill).toEqual({ vin: V1, deliveryDate: '2026-12-30' })
  })
  it('เลขถังที่อยู่ใบอื่นแล้ว ไม่เติม แต่เตือน', () => {
    const r = chk([{ phone: '66890000001', vin: V2 }])
    expect(r.fills).toEqual([]); expect(r.rows[0].state).toBe('diff'); expect(bookingListLines(r).join()).toContain('มานี')
  })
  it('สถานะและราคาไม่ตรง บอกให้เห็น · ใบถอนแล้วไม่เติมอะไร', () => {
    const r = chk([{ bookingNo: 'BK-002', status: 'ส่งมอบแล้ว', price: 1 }, { bookingNo: 'BK-003', status: 'รอรถ', vin: V1, delivery: '2026-12-30' }])
    expect(r.rows[0].diffs.join()).toContain('ส่งมอบแล้ว')
    expect(r.rows[1].fill).toEqual({}); expect(r.rows[1].diffs).toEqual(['ในแอปถอนจองแล้ว'])
  })
  it('คำว่า "รอส่งมอบ" ไม่ใช่ส่งมอบแล้ว', () => { expect(docRowClosed('รอส่งมอบ')).toBe(''); expect(docRowClosed('Delivered')).toBe('out'); expect(docRowClosed('cancelled')).toBe('off') })
  it('คันที่ไม่มีในแอป → ข้อความให้ทีมคีย์', () => {
    const r = chk([{ custName: 'คนใหม่ ทดสอบ', phone: '0899999999', model: 'S05', date: '2026-12-20' }])
    expect(r.missing).toBe(1); expect(missingBookingsText(r)).toContain('จอง 20/12/2569'.slice(0, 9))
  })
  it('อ่านคำตอบ AI เป็นหมวดนี้ได้ และไม่เข้าคลังความรู้', () => {
    const res = parseDocReply(JSON.stringify({ category: 'booking_list', title: 'รายการจอง', summary: 'x', cars: [{ custName: 'ก', bookingNo: '1' }, {}] }))
    expect(res.cars).toHaveLength(1); expect(defaultSavePlan(res).blist).toBe(true); expect(NO_KB_CATEGORIES).toContain('booking_list')
  })
})
