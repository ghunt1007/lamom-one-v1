import { it, expect } from 'vitest'
import { cleanLinks, linkPlan, linkLines, linkMore, linkDoneLines, linkSellerNotices, linkNotices } from './docLinks.js'
import { closedDayAsk, closedDayAnswer } from './closedDay.js'
import { salesAlias } from './salesPhrase.js'
import { custAsk } from './custAsk.js'
import { parseOpsSpec } from './opsQuestions.js'

const read = (category, raw) => ({ category, links: cleanLinks(category, raw) })
const staff = [{ id: 's1', firstName: 'สมชาย', lastName: 'ใจดี', dept: 'ฝ่ายบริการ' }]
const ctx = {
  today: '2026-12-24', by: 'แอดมิน', staff,
  bookings: [{ id: 'b1', custName: 'ฝน', salesName: 'กมล', deliveryDate: '2027-01-01', deliveryTime: '10:00', status: 'จอง' }, { id: 'b2', custName: 'ส่งแล้ว', deliveryDate: '2027-01-01', status: 'ส่งมอบแล้ว' }],
  existing: {
    holidays: [{ id: 'h1', name: 'วันขึ้นปีใหม่', date: '2027-01-01', type: 'national', showroomOpen: true, departments: [] }],
    test_drives: [{ customerName: 'นิด', staff: 'กมล', date: '2027-01-02', time: '9:30', status: 'scheduled' }, { customerName: 'ยกเลิก', date: '2027-01-02', status: 'cancelled' }],
    appointments: [], leave_requests: [{ staff: 'สมชาย ใจดี', type: 'personal', status: 'approved', from: '2027-01-05', to: '2027-01-05', days: 1 }],
  },
}

it('ประกาศร้านปิดวันปีใหม่ แก้วันหยุดราชการที่ลงไว้ว่าเปิด และบอกนัดที่ชน', () => {
  const r = read('holiday_notice', [{ name: 'ปีใหม่', date: '2027-01-01', open: false }, { name: 'ปีใหม่', date: '2027-01-02', open: false }])
  const p = linkPlan(r, ctx)
  expect(p.updates).toMatchObject([{ col: 'holidays', id: 'h1', patch: { showroomOpen: false }, before: { showroomOpen: true } }])
  expect(p.items).toHaveLength(1)
  expect(linkDoneLines(r, p).join()).toContain('แก้วันหยุดที่ลงไว้แล้ว')
  const more = linkMore(r, ctx).join('\n')
  expect(more).toContain('ตรงวันที่ร้านปิด 2 นัด'); expect(more).toContain('01/01/2570 10:00 น. ส่งมอบ ฝน'); expect(more).toContain('02/01/2570 09:30 น. ทดลองขับ นิด')
  expect(more).not.toMatch(/ส่งแล้ว|ยกเลิก/)
  expect(linkSellerNotices(r, p, ctx)).toMatchObject([{ names: ['กมล'] }])
})

it('ประกาศไม่ได้บอกว่าปิดหรือเปิด ไม่ไปแก้ของที่ตั้งไว้', () => {
  const r = read('holiday_notice', [{ name: 'ปีใหม่', date: '2027-01-01' }])
  expect(linkPlan(r, ctx)).toMatchObject({ items: [], updates: [], dups: 1 })
  expect(linkMore(r, ctx)).toEqual([])
})

it('หยุดเฉพาะบางฝ่าย ร้านยังเปิด', () => {
  const r = read('holiday_notice', [{ name: 'สัมมนา', date: '2027-01-10', departments: ['บริการ'] }])
  expect(linkPlan(r, ctx).items[0].data).toMatchObject({ showroomOpen: true, departments: ['ฝ่ายบริการ'] })
  expect(linkLines(r)[0]).toContain('หยุดเฉพาะ บริการ')
})

it('ใบลาไม่นับวันหยุดของฝ่าย และบอกวันลาที่ใช้ไปแล้วให้ผู้อนุมัติ', () => {
  const r = read('leave_form', { staff: 'สมชาย ใจดี', type: 'personal', from: '2027-01-01', to: '2027-01-03' })
  const p = linkPlan(r, ctx)
  expect(p.items[0].data).toMatchObject({ days: 2, dept: 'ฝ่ายบริการ' })
  expect(linkNotices(r, p, ctx)[0].body).toContain('ปีนี้ลากิจไปแล้ว 1 วัน')
  expect(linkPlan(read('leave_form', { staff: 'สมชาย ใจดี', type: 'personal', from: '2027-01-01', to: '2027-01-01' }), ctx).blocked[0].why).toContain('วันหยุดของฝ่ายนี้')
  expect(read('leave_form', { staff: 'ก', type: 'paternity', from: '2027-01-05' }).links[0].type).toBe('paternity')
})

it('ถามนัดที่ตรงวันร้านปิด', () => {
  for (const q of ['ใครนัดวันร้านปิด', 'มีนัดตรงวันที่ร้านปิดไหม', 'ลูกค้าคนไหนนัดตรงวันหยุดร้าน', 'นัดส่งมอบตรงวันร้านปิด']) expect(parseOpsSpec(q), q).toEqual({ kind: 'closedday' })
  for (const q of ['วันหยุดร้านวันไหน', 'พรุ่งนี้ร้านปิดไหม', 'ร้านปิดกี่โมง']) expect(closedDayAsk(q), q).toBeNull()
  const d = { holidays: [{ date: '2027-01-01', name: 'ปีใหม่', showroomOpen: false }], bookings: ctx.bookings }
  expect(closedDayAnswer(d, '2026-12-24')).toMatchObject({ n: 1 })
  expect(closedDayAnswer(d, '2027-01-02').text).toContain('ยังไม่มีวัน')
})

it('ถามว่าลดให้ลูกค้าได้อีกเท่าไหร่ ได้สถานะคำขอหรือวิธีขอเพิ่ม', () => {
  for (const q of ['ลดให้ฝนได้อีกเท่าไหร่', 'ลดเพิ่มให้ฝนได้ไหม']) expect(custAsk(salesAlias(q)), q).toEqual({ who: 'ฝน', topic: 'discreq' })
})
