import { it, expect } from 'vitest'
import { dayAsk, clashes, clashText, otTopText, webReviewText, postsText, jobsDoneText, docsNText } from './dayAsk.js'
const T = '2026-12-29'
it('จับคำถาม ไม่แย่งของเดิม', () => {
  for (const [q, k] of [['มีลูกค้านัดซ้อนกันไหม', 'clash'], ['เดือนนี้ใครทำ OT เยอะสุด', 'ottop'], ['คะแนนรีวิว google เท่าไหร่', 'webreview'], ['โพสต์วันนี้มีอะไรต้องลง', 'posts'], ['งานซ่อมเสร็จวันนี้กี่คัน', 'jobsdone'], ['เมื่อวานซ่อมเสร็จกี่คัน', 'jobsdone']]) expect(dayAsk(q)?.kind, q).toBe(k)
  for (const q of ['ช่วยตอบรีวิว google', 'เขียนโพสต์ขาย S05', 'นัดลูกค้าชนวันหยุดไหม', 'รถซ่อมเสร็จหรือยัง', 'ขอทำ OT วันนี้']) expect(dayAsk(q), q).toBeNull()
})
it('นัดซ้อนนับเฉพาะคนรับนัดหรือรถเดียวกัน และไม่นับลูกค้าคนเดียวกัน', () => {
  const a = [{ custName: 'ก', phone: '0811111111', salesperson: 'วิภา', date: T, time: '10:00' }, { custName: 'ข', phone: '0822222222', salesperson: 'วิภา', date: T, time: '10:20' }, { custName: 'ค', salesperson: 'กมล', date: T, time: '10:00' }, { custName: 'ง', salesperson: 'วิภา', date: T, time: '10:10', status: 'cancelled' }]
  const t = [{ customerName: 'ก', phone: '0811111111', staff: 'วิภา', model: 'S05', date: T, time: '10:15' }]
  const l = clashes(a, t, T)
  expect(l.map(x => x.a.n + x.b.n).sort()).toEqual(['กข', 'กข'])
  expect(clashText(clashes(a.slice(0, 1), t, T))).toContain('ไม่มีนัด')
})
it('OT รีวิว โพสต์ ซ่อมเสร็จ', () => {
  expect(otTopText([{ staff: 'ก', hours: 3, date: '2026-12-01', status: 'approved' }, { staff: 'ข', hours: 5, date: '2026-12-02', status: 'approved' }, { staff: 'ก', hours: 9, date: '2026-12-02', status: 'pending' }], '2026-12', 'เดือนนี้')).toMatch(/รวม 8 ชม[\s\S]*1\. ข 5[\s\S]*รออนุมัติอีก 1/)
  expect(webReviewText([{ platform: 'google', rating: 5, reply: 'x' }, { platform: 'google', rating: 2 }])).toContain('Google เฉลี่ย 3.5 จาก 2 รีวิว · 3 ดาวลงมา 1 · ยังไม่ตอบ 1')
  expect(postsText([{ title: 'รีวิว', publishDate: T }, { title: 'เก่า', publishDate: '2026-12-20' }, { title: 'ลงแล้ว', publishDate: T, status: 'published' }], T)).toMatch(/ต้องลงวันนี้ 1[\s\S]*เลยวันแล้วยังไม่ลง 1/)
  expect(jobsDoneText([{ doneAt: '2026-12-29T03:00:00Z', plate: '1กก1', status: 'delivered' }, { doneAt: '2026-12-28T10:00:00Z' }], T, 'วันนี้')).toContain('ซ่อมเสร็จ 1 งาน · ส่งคืนแล้ว 1')
})
it('นับเอกสารการเงิน ไม่นับร่างและยกเลิก', () => {
  expect(dayAsk('ใบกำกับออกไปกี่ใบเดือนนี้')).toMatchObject({ kind: 'docsn', prev: false }); expect(dayAsk('ออกใบกำกับยังไง')).toBeNull()
  const d = { date: '2026-12-02', items: [{ qty: 1, price: 1000 }] }
  expect(docsNText([{ ...d, type: 'tax_invoice' }, { ...d, type: 'receipt', isDraft: true }, { ...d, type: 'receipt', status: 'cancelled' }], '2026-12', 'เดือนนี้')).toMatch(/1 ใบ\n• ใบกำกับภาษี 1 ใบ/)
})
