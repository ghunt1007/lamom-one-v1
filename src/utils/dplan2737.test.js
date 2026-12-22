import { describe, it, expect } from 'vitest'
import { parseDocReply, deliveryPlanCheck, deliveryPlanLines, deliveryPlanNotice, defaultSavePlan, docPending, resultFromHistory } from './docReader.js'
import { docReadReply } from '../../workers/lineDoc.js'

const bks = [
  { id: 'b1', bookingNo: 'BK-1', custName: 'สมชาย ทดสอบ', model: 'S07', status: 'รอส่งมอบ', deliveryDate: '2026-12-24', salesName: 'เอ' },
  { id: 'b2', bookingNo: 'BK-2', custName: 'สมหญิง ตัวอย่าง', model: 'L07', status: 'รอรถ', deliveryDate: '', salesName: 'บี', vin: 'LVTDB12345678901' },
  { id: 'b3', bookingNo: 'BK-3', custName: 'มานี มีนา', model: 'S07', status: 'รอส่งมอบ', deliveryDate: '2026-12-26', salesName: 'เอ' },
  { id: 'b4', bookingNo: 'BK-4', custName: 'ปิติ', model: 'S05', status: 'ส่งมอบแล้ว', deliveryDate: '2026-12-01', salesName: 'บี' },
]
describe('v1.0.2737 delivery_plan', () => {
  it('parses rows into cars and plans notify', () => {
    const r = parseDocReply(JSON.stringify({ category: 'delivery_plan', title: 'ตารางส่งมอบ', summary: 's', cars: [{ custName: 'สมชาย ทดสอบ', date: '2026-12-24', time: '9.30' }, { custName: 'x' }] }))
    expect(r.cars).toEqual([{ custName: 'สมชาย ทดสอบ', bookingNo: '', vin: '', model: '', color: '', date: '2026-12-24', time: '09:30', sales: '' }])
    expect(defaultSavePlan(r).dplan).toBe(true)
    expect(resultFromHistory({ category: 'delivery_plan', title: 't', pending: docPending(r) }).cars.length).toBe(1)
  })
  it('compares dates by booking no / vin / name', () => {
    const dp = deliveryPlanCheck([
      { custName: 'คุณสมชาย ทดสอบ', date: '2026-12-24', time: '10:00' },
      { custName: '', vin: 'LVTDB12345678901', date: '2026-12-25' },
      { bookingNo: 'bk3', custName: 'มานี', date: '2026-12-27' },
      { custName: 'ใครไม่รู้', date: '2026-12-28', sales: 'ซี' },
      { bookingNo: 'BK-4', date: '2026-12-29' },
    ], bks)
    expect(dp.rows.map(x => x.state)).toEqual(['same', 'nodate', 'diff', 'missing', 'done'])
    expect(Object.keys(dp.bySeller).sort()).toEqual(['ซี', 'บี', 'เอ'])
    const t = deliveryPlanLines(dp).join('\n')
    expect(t).toContain('🗓️ ตารางส่งมอบ 5 คัน: ตรงกับใบจอง 1 · วันไม่ตรง 1 · ใบจองยังไม่มีวันนัด 1 · ไม่พบใบจอง 1 · ส่งมอบไปแล้ว 1')
    expect(t).toContain('• มานี · S07 · ตาราง 27/12/2569 · ในแอป 26/12/2569 · 👤 เอ')
    expect(t).toContain('แก้ "วันนัดส่งมอบ" ใน Google Sheet')
    const n = deliveryPlanNotice('เอ', dp.bySeller['เอ'])
    expect(n.title).toContain('2 คัน')
    expect(n.body).toContain('มานี 27/12/2569 (เดิมในแอป 26/12/2569)')
  })
  it('LINE reply includes plan lines', () => {
    const res = parseDocReply(JSON.stringify({ category: 'delivery_plan', title: 'ตาราง', summary: 's', cars: [{ bookingNo: 'BK-3', date: '2026-12-27' }] }))
    const out = docReadReply(res, { code: 'AB12', dplan: deliveryPlanCheck(res.cars, bks) })
    expect(JSON.stringify(out)).toContain('วันไม่ตรง 1')
  })
})
