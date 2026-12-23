import { it, expect } from 'vitest'
import { parseLineCommand } from '../../workers/daily-report.js'
import { lineOpsAnswer } from '../../workers/lineOps.js'
import { parsePaySpec, parsePayCustomer } from './payQuestions.js'
import { custApptAnswer, parseOpsSpec } from './opsQuestions.js'

it('บอกเงินดาวน์ของลูกค้าแล้วถามค่างวด → ไม่เอาเงินดาวน์เป็นราคารถ', () => {
  expect(parsePaySpec('วิภาดาวน์ได้ 100000 ผ่อนเท่าไหร่', [])).toBe(null)
  expect(parsePayCustomer('วิภาดาวน์ได้ 100000 ผ่อนเท่าไหร่')).toEqual({ q: 'วิภา', rest: 'ดาวน์ได้ 100000' })
  expect(parseLineCommand('วิภาดาวน์ได้แสนนึงผ่อนเท่าไหร่')).toMatchObject({ type: 'paycust', q: 'วิภา' })
  const cat = [{ brand: 'DEEPAL', model: 'S07', price: 1000000, year: 2026 }]
  expect(parsePaySpec('ผ่อน S07 ดาวน์ได้ 2 แสน', cat)).toMatchObject({ price: 1000000, downPct: 20 })
})
it('ถามถึงลูกค้า/เซลส์รายคน ไปถูกคำตอบ', () => {
  const p = parseLineCommand
  expect(p('สมชายมีงานค้างอะไรบ้าง')).toMatchObject({ type: 'sellerbrief', what: 'tasks', who: 'สมชาย' })
  expect(p('ไฟแนนซ์วิภาถึงไหนแล้ว')).toMatchObject({ type: 'find', q: 'วิภา', ask: 'fin' })
  expect(p('ยอดจัดวิภาเท่าไหร่')).toMatchObject({ type: 'find', q: 'วิภา', ask: 'loan' })
  for (const q of ['สมชายได้รถวันไหน', 'รถสมชายมาหรือยัง']) expect(p(q)).toMatchObject({ type: 'find', q: 'สมชาย', ask: 'delivery' })
  expect(p('วิภายังไม่ตอบไลน์')).toMatchObject({ type: 'note' })
  expect(p('ใครยังไม่ตอบไลน์').type).toBe('ops')
  expect(p('วันนี้ต้องปิดใคร')).toMatchObject({ kind: 'topscore' })
  expect(p('ใครครบกำหนดโทรวันนี้')).toMatchObject({ type: 'calllist' })
})
it('นัดของลูกค้าคนเดียว: รวมโทร โชว์รูม ทดลองขับ · ชื่อที่ไม่ใช่เซลส์ก็ตอบได้', () => {
  const d = { customers: [{ id: 'a', firstName: 'วิภา', lastName: 'ดี', phone: '0811111111', assignedTo: 'เอ' }, { id: 'b', firstName: 'วิภาดา', phone: '0822222222', assignedTo: 'เอ' }],
    followups: [{ customerId: 'a', status: 'pending', dueDate: '2026-12-20', purpose: 'ตามใบเสนอ' }, { customerId: 'a', status: 'done', dueDate: '2026-12-26' }, { customerId: 'b', status: 'pending', dueDate: '2026-12-26' }],
    appointments: [{ customerId: 'a', date: '2026-12-25', time: '10:00', status: 'scheduled', salesperson: 'เอ', purpose: 'เซ็นสัญญา' }], test_drives: [{ phone: '081-111-1111', date: '2026-12-26', time: '13:00', status: 'confirmed', staff: 'เอ', model: 'S07' }, { customerId: 'a', date: '2026-12-01', status: 'scheduled' }] }
  expect(parseOpsSpec('วิภามีนัดอะไรบ้าง')).toEqual({ kind: 'custappt', who: 'วิภา' })
  expect(parseOpsSpec('ฉันมีนัดอะไรบ้าง')).toEqual({ kind: 'apptday', day: 'today' })
  const r = custApptAnswer('วิภา', d, '2026-12-24')
  expect(r.n).toBe(3)
  expect(r.text).toMatch(/20\/12\/2569.*ตามใบเสนอ ⚠️ เลยกำหนด[^]*25\/12\/2569 10:00 น\. · 🏬 เซ็นสัญญา[^]*26\/12\/2569 13:00 น\. · 🚗 ทดลองขับ S07/)
  expect(r.text).not.toContain('วิภาดา')
  expect(lineOpsAnswer('apptday', { day: 'tomorrow', who: 'วิภา' }, structuredClone(d), '2026-12-24', () => true, 'วิภามีนัดอะไรพรุ่งนี้')).toContain('นัดของ วิภา ดี')
  expect(custApptAnswer('ไม่มีใคร', d, '2026-12-24')).toBe(null)
})
it('สำนวนเซลส์ที่เดิมเงียบ/ตอบผิดเรื่อง', async () => {
  const p = parseLineCommand
  expect(p('วิภาอยากเปลี่ยนสีเป็นสีดำ')).toMatchObject({ type: expect.not.stringMatching('note') })
  for (const q of ['โทรวิภา', 'วิภาเป็นใคร', 'วิภาจะซื้อไหม', 'ควรคุยอะไรกับวิภา', 'ปิดการขายวิภายังไงดี']) expect(p(q)).toMatchObject({ type: 'find', q: 'วิภา' })
  expect(p('วิภาต้องดาวน์เท่าไหร่')).toMatchObject({ type: 'find', ask: 'loan' })
  expect(p('ข้อดีของ S07')).toMatchObject({ type: 'model' })
  expect(p('ใครจอง S07 สีขาวบ้าง')).toMatchObject({ kind: 'bookmodel', spec: { color: 'ขาว' } })
  expect(p('ค่าไฟเดือนละเท่าไหร่ขับวันละ 50 กิโล').kind).toBe(undefined)
  const { kmPerMonth, parseModelSpec } = await import('./modelQuestions.js')
  expect([kmPerMonth('ขับวันละ 80 กิโล'), kmPerMonth('เดือนละ 2,000 กม.'), kmPerMonth('วิ่ง 100 กม. ต่อวัน'), kmPerMonth('ค่าไฟเดือนละเท่าไหร่')]).toEqual([2400, 2000, 3000, 0])
  expect(parseModelSpec('S07 ประหยัดน้ำมันเดือนละเท่าไหร่', [{ brand: 'DEEPAL', model: 'S07', price: 1e6 }])).toMatchObject({ about: 'elec' })
})
