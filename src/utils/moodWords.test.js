import { describe, it, expect } from 'vitest'
import { moodOf, moodRows, worried } from './moodWords.js'
describe('อารมณ์จากบันทึก', () => {
  it('คำปฏิเสธไม่กลายเป็นคำชม และคำที่บังเอิญซ้อนกันไม่นับ', () => {
    for (const t of ['ลูกค้าไม่พอใจเรื่องของแถม', 'ไม่ประทับใจเซลส์คนเดิม', 'บอกว่ารอนานมาก', 'ตอบช้า', 'รอรถนานเกินไป', 'แอร์มีปัญหา', 'ลูกค้ากังวลเรื่องแบต']) expect(moodOf(t).mood, t).toBe('bad')
    for (const t of ['โทรพรุ่งนี้เช้า', 'นัด 9 โมงเช้า', 'ไม่มีปัญหา โอนได้', 'ไม่ชอบสีดำ ขอสีเทา', 'กลัวโดนแย่งรถ', 'ช้างเผือก', 'ไม่รับสาย']) expect(moodOf(t).mood, t).toBe('')
    for (const t of ['ลูกค้าประทับใจมาก', 'ชอบ S07 มาก', 'บริการดี']) expect(moodOf(t).mood, t).toBe('good')
    expect(moodOf('บริการช้า').words).toEqual(['ช้า'])
  })
  it('ดีขึ้นทีหลัง = ไม่ต้องตามแล้ว · ดาวน้อยนับเป็นด้านลบแม้ไม่มีคำบอก', () => {
    const r = moodRows([{ customerId: 'a', text: 'ไม่พอใจ', date: '2026-12-01' }, { customerId: 'a', text: 'ประทับใจแล้ว', date: '2026-12-05' }, { customerId: 'b', text: 'เฉย ๆ', score: 1, date: '2026-12-02' }, { customerId: 'c', text: 'โกรธ', date: '2026-01-01' }], '2026-10-01')
    expect(worried(r).map(x => x.customerId)).toEqual(['b'])
  })
})
