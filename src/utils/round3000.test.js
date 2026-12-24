import { it, expect } from 'vitest'
import { closedDayAsk, closedDayAnswer, closedSpans } from './closedDay.js'
import { templateDraft } from './draftTemplates.js'
import { salesAlias } from './salesPhrase.js'

const holidays = [['2026-12-31', 'สิ้นปี'], ['2027-01-01', 'ปีใหม่'], ['2027-01-02', 'ปีใหม่'], ['2027-04-13', 'สงกรานต์']].map(([date, name]) => ({ date, name, showroomOpen: false }))

it('ข้อความแจ้งวันหยุดร้าน รวมวันติดกันเป็นช่วงเดียว', () => {
  for (const q of ['ข้อความแจ้งร้านหยุดปีใหม่', 'ข้อความบอกลูกค้าว่าร้านปิด', 'ลูกค้าถามว่าปีใหม่เปิดไหม', 'ลูกค้าถามปีใหม่ร้านหยุดวันไหน']) expect(closedDayAsk(q), q).toEqual({ kind: 'closedday', m: 'notice' })
  for (const q of ['ข้อความอวยพรปีใหม่', 'ปีใหม่ร้านเปิดไหม', 'ข้อความแจ้งรถมาแล้ว']) expect(closedDayAsk(q), q).toBeNull()
  const days = new Map(holidays.map(h => [h.date, h.name]))
  expect(closedSpans(days)).toHaveLength(2)
  const t = closedDayAnswer({ holidays, m: 'notice' }, '2026-12-24').text
  expect(t).toContain('31/12/2569 – 02/01/2570 (สิ้นปี / ปีใหม่)')
  expect(closedDayAnswer({ holidays: [], m: 'notice' }, '2026-12-24').text).toContain('ยังไม่มีวันที่ตั้ง')
})

it('มีนัดชนวันปิด ได้ข้อความขอเลื่อนนัดเฉพาะวันที่ชน', () => {
  const t = closedDayAnswer({ holidays, bookings: [{ custName: 'ฝน', deliveryDate: '2027-01-01', status: 'จอง' }] }, '2026-12-24').text
  expect(t).toContain('ปิดทำการพอดี (01/01/2570)')
  expect(closedDayAnswer({ holidays }, '2026-12-24').text).not.toContain('ข้อความส่งลูกค้า')
})

it('ข้อความขอเลื่อนนัดรายคนเมื่อ AI ไม่ว่าง', () => {
  expect(salesAlias('ข้อความเลื่อนนัดฝน')).toBe('ร่างข้อความขอเลื่อนนัดฝน')
  expect(templateDraft('ขอเลื่อนนัด', { c: { firstName: 'ฝน' } })).toMatch(/^สวัสดีครับคุณฝน ต้องขออนุญาตเลื่อนนัด/)
  expect(salesAlias('ไฟแนนซ์หยุดวันไหน')).toBe('วันหยุดธนาคาร')
})
