import { it, expect } from 'vitest'
import { docCallList } from './docCallList.js'

const cs = [{ id: '1', firstName: 'ก', phone: '081-111-1111' }, { id: '2', firstName: 'ข', phone: '0822222222' }, { id: '3', firstName: 'ค', phone: '' }, { id: '4', phone: '0844444444', deleted: true }]
it('รวมคนที่ควรโทรจากโปร เรท ราคา ไม่ซ้ำคน', () => {
  const r = docCallList(cs, { promo: [{ c: cs[0], model: 'S07', reason: 'model' }, { c: cs[2], model: 'S07' }, { c: cs[3], model: 'S07' }], rate: [{ customerId: '1', newRate: 1.99, save: 850 }], price: [{ phone: '+66 82 222 2222', name: 'S05', diff: -30000 }, { customerId: 'ไม่มี', name: 'S05', diff: 100 }] })
  expect(r.map(x => x.c.id)).toEqual(['1', '2'])
  expect(r[0].why).toBe('ดอกเบี้ยใหม่ 1.99% ค่างวดถูกลง ~850/เดือน · โปรใหม่ S07')
  expect(r[1].why).toBe('S05 ราคาลด 30,000 บาท')
  expect(docCallList(cs, { price: [{ customerId: '2', name: 'S05', diff: 20000 }] })[0].why).toContain('รีบปิด')
  expect(docCallList()).toEqual([])
})
import { custGroupAsk, custGroupAnswer } from './custGroupAsk.js'
import { parseLineLead } from './leadText.js'
import { parseOpsSpec } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
it('ถามกลุ่มลูกค้า', () => {
  for (const t of ['โปรใหม่โทรหาใครดี', 'ใครควรได้โปรนี้', 'ลูกค้าที่ควรแจ้งโปร', 'โปรนี้ช่วยใครได้บ้าง']) expect(parseOpsSpec(t), t).toMatchObject({ kind: 'custgroup', by: 'promo' })
  expect(custGroupAsk('ลูกค้าอาชีพข้าราชการมีใครบ้าง')).toMatchObject({ by: 'occ', v: 'ข้าราชการ' })
  expect(custGroupAsk('ลูกค้าอยู่บางบัวทองกี่คน')).toMatchObject({ by: 'area', v: 'บางบัวทอง' })
  for (const t of ['ลูกค้าข้าราชการใช้เอกสารอะไร', 'โปรนี้หมดเมื่อไหร่', 'ลูกค้าอยู่ระหว่างรอไฟแนนซ์']) expect(custGroupAsk(t), t).toBeNull()
  const c = [{ firstName: 'มานะ', occupation: 'ราชการ/รัฐวิสาหกิจ', address: '9 ต.บาง บัวทอง', temperature: 'hot', phone: '081' }, { firstName: 'นิด' }]
  expect(custGroupAnswer(c, { by: 'occ', v: 'ครู' }).text).toContain('มานะ · HOT')
  expect(custGroupAnswer(c, { by: 'area', v: 'บางบัวทอง' })).toMatchObject({ n: 1 })
  const p = [{ id: 'p', type: 'brand', title: 'ลด S07', amount: 30000, brand: 'DEEPAL', model: 'S07', dateFrom: '2026-12-01', dateTo: '2026-12-26', status: 'active' }]
  const r = custGroupAnswer([{ id: '1', firstName: 'มานะ', interestedModel: 'S07', stage: 'pp', phone: '0811' }], { by: 'promo' }, { programs: p, today: '2026-12-24' })
  expect(r.text).toContain('โปรหมดใน 2 วัน')
})
it('ชื่อลีดไม่ติดคำว่าเบอร์/โทร', () => {
  for (const [t, n] of [['ลีดใหม่ ชื่อสมปอง เบอร์ 0899998888', 'สมปอง'], ['เพิ่มลูกค้า คุณสมปอง ใจดี เบอร์โทร: 089-999-8888 สนใจ S07', 'สมปอง ใจดี'], ['ลีดใหม่ สมปอง 0899998888', 'สมปอง'], ['ลีดใหม่ สมปอง ไลน์ @som.p', 'สมปอง']]) expect(parseLineLead(t)?.name, t).toBe(n)
  expect(normalizeQuery('เบอร์นี้ลูกค้าใคร 082-000-0005')).toBe('ดูลูกค้า 0820000005')
})
import { phoneAsk, customersByPhone, phoneAskText } from './phoneAsk.js'
it('หาลูกค้าด้วยเบอร์', () => {
  for (const t of ['0820000005', '082-000-0005', 'ดูลูกค้า 0820000005', 'หาลูกค้า 0820000005', 'หาลูกค้าเบอร์ 082 000 0005', 'เบอร์นี้ลูกค้าใคร 0820000005', 'ใครเบอร์ 0820000005', '0820000005 คือใคร', '0820000005 ของใคร', '0820000005 ลูกค้าใคร', 'เช็คเบอร์ 0820000005 มีในระบบไหม']) expect(phoneAsk(t), t).toEqual({ digits: '0820000005', end: false })
  expect(phoneAsk('หาลูกค้าเบอร์ลงท้าย 0005')).toEqual({ digits: '0005', end: true })
  for (const t of ['ลีดใหม่ สมปอง 0820000005', '0820000005 สนใจ S07', 'โทรหามานะ', 'ลูกค้า 5 คน', '1569000', 'เบอร์มานะ']) expect(phoneAsk(t), t).toBeNull()
  const cs = [{ firstName: 'ก', phone: '+66820000005' }, { firstName: 'ข', phone: '0990000005' }, { firstName: 'ค', phone: '0820000005', deleted: true }]
  expect(customersByPhone(cs, phoneAsk('0820000005')).map(c => c.firstName)).toEqual(['ก'])
  expect(phoneAskText(customersByPhone(cs, phoneAsk('เบอร์ลงท้าย 0005')), phoneAsk('เบอร์ลงท้าย 0005'))).toContain('2 คน')
  expect(phoneAskText([], phoneAsk('0811111111'))).toContain('ลีดใหม่')
})
import { custAsk, custAskLine } from './custAsk.js'
it('ถามขั้นลูกค้า + เช็คระยะรายคน', () => {
  for (const t of ['ลูกค้าอยู่ขั้นไหนบ้าง', 'ลูกค้าแต่ละขั้นมีกี่คน', 'แต่ละขั้นมีลูกค้ากี่คน']) expect(custGroupAsk(t), t).toEqual({ kind: 'custgroup', by: 'stage' })
  expect(custGroupAnswer([{ stage: 'pp', temperature: 'hot' }, { stage: 'booked' }, { stage: 'pp', isLost: true }], { by: 'stage' }).text).toContain('กำลังคุย 1 คน (🔥 HOT 1)')
  for (const t of ['มานะเช็คระยะเมื่อไหร่', 'มานะต้องเข้าศูนย์วันไหน', 'รถมานะเช็คระยะครั้งหน้าเมื่อไหร่']) expect(custAsk(t), t).toEqual({ who: 'มานะ', topic: 'service' })
  for (const t of ['เช็คระยะเมื่อไหร่', 'รถต้องเช็คระยะเมื่อไหร่', 'S05 เช็คระยะเมื่อไหร่']) expect(custAsk(t), t).toBeNull()
  expect(custAskLine('service', { c: { phone: '0811111111' }, reminders: [{ phone: '0811111111', dueDate: '2027-01-10' }], today: '2026-12-24' })).toContain('10/01/2570')
  expect(custAskLine('service', { c: { phone: '0811111111' }, today: '2026-12-24' })).toContain('ยังไม่มีกำหนด')
})
