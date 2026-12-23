import { describe, it, expect } from 'vitest'
import { oldCarAsk, oldCarAnswer } from './oldCarAsk.js'
import { calledWhoAsk, calledWhoAnswer } from './calledWho.js'
import { howtoAsk, howtoText } from './saleHowto.js'
import { custAsk, custAskLine } from './custAsk.js'
import { normalizeQuery } from './queryNormalize.js'
import { LINE_OPS } from '../../workers/lineOps.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('ราคารับเทิร์นรถเก่า', () => {
  it('ถามแบบต่างๆ', () => {
    for (const q of ['รถเก่า honda city 2018 ตีเท่าไหร่', 'ตีราคารถเก่า honda city 2018', 'honda city 2018 รับเทิร์นเท่าไหร่', 'ฮอนด้า ซิตี้ 2561 ตีได้เท่าไหร่', 'city 2018 เทิร์นได้เท่าไหร่'])
      { expect(oldCarAsk(q), q).toMatchObject({ year: 2018 }); expect(parseLineCommand(q), q).toMatchObject({ type: 'ops', kind: 'oldcar' }) }
    for (const q of ['S05 ราคาเท่าไหร่', 'รถเก่ามานะตีเท่าไหร่', 'มานะเทิร์นรถได้เท่าไหร่', 'รถเทิร์นวิภา 300000', 'S07 ผ่อนเท่าไหร่', 'AION V ราคาเท่าไหร่', 'รับเทิร์นไหม']) expect(oldCarAsk(q), q).toBe(null)
  })
  it('ใช้ราคาที่ร้านเคยเสนอ ไม่โชว์ชื่อลูกค้า', () => {
    const rows = [{ customer: 'มานะ', oldCar: 'Honda City 2018', offerPrice: 320000, mileage: 80000, grade: 'B', date: '2026-12-01' }, { customer: 'ก', oldCar: 'ฮอนด้า ซิตี้ ปี 2562', offerPrice: 350000, date: '2026-11-01' },
      { oldCar: 'Honda City 2010', offerPrice: 90000 }, { oldCar: 'Honda Civic 2018', offerPrice: 500000 }, { oldCar: 'Honda City 2018', offerPrice: 0 }, { oldCar: 'Honda City 2018', offerPrice: 1, deleted: true }]
    const r = oldCarAnswer(rows, oldCarAsk('honda city 2018 ตีเท่าไหร่'))
    expect(r.n).toBe(2); expect(r.text).toContain('฿320,000 – ฿350,000'); expect(r.text).not.toContain('มานะ')
    expect(oldCarAnswer(rows, oldCarAsk('toyota vios 2018 ตีเท่าไหร่'))).toMatchObject({ n: 0 })
    expect(oldCarAnswer([{ oldCar: 'Isuzu D Max 2020', offerPrice: 450000 }], oldCarAsk('ดีแม็กซ์ 2020 ตีเท่าไหร่')).n).toBe(1)
  })
})
describe('ติดต่อใครไปบ้าง', () => {
  it('แยก "โทรไปแล้ว" กับ "ควรโทร"', () => {
    expect(calledWhoAsk('เมื่อวานโทรหาใครบ้าง')).toEqual({ day: -1, calls: true })
    expect(calledWhoAsk('วันนี้คุยกับใครไปแล้วบ้าง')).toEqual({ day: 0, calls: false })
    for (const q of ['วันนี้โทรหาใคร', 'วันนี้ต้องโทรหาใครบ้าง', 'วันนี้โทรหาใครดี', 'มานะโทรหาใคร']) expect(calledWhoAsk(q), q).toBe(null)
  })
  it('นับตามวันไทย รวมคนเดิม ไม่โชว์ลูกค้าที่ไม่เห็นสิทธิ์', () => {
    const L = [{ customerId: 'a', type: 'call', note: 'สนใจ', createdBy: 'วิภา', createdAt: '2026-12-22T18:00:00Z' }, { customerId: 'a', type: 'line', createdBy: 'วิภา', createdAt: '2026-12-23T03:00:00Z' }, { customerId: 'x', type: 'call', createdAt: '2026-12-23T03:00:00Z' }, { customerId: 'a', type: 'call', createdAt: '2026-12-22T10:00:00Z' }]
    const r = calledWhoAnswer(L, [{ id: 'a', firstName: 'มานะ' }], { today: '2026-12-24', day: -1 })
    expect(r.n).toBe(1); expect(r.text).toContain('1 คน · 2 ครั้ง')
    expect(LINE_OPS.calledwho.cols).toMatchObject({ comm_logs: 'createdBy', customers: 'assignedTo' })
  })
})
it('เหลือกี่งวด', () => {
  expect(custAsk('มานะเหลืออีกกี่งวด')).toMatchObject({ who: 'มานะ', topic: 'left' })
  const b = { status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-06-20', installments: 60, monthly: 15000, down: 1, price: 2 }
  expect(custAskLine('left', { b, today: '2026-12-19' })).toContain('ผ่อนมาราว 5 งวด เหลือราว 55 จาก 60')
  expect(custAskLine('left', { b, today: '2026-12-24' })).toContain('ผ่อนมาราว 6 งวด')
  expect(custAskLine('left', { b: { ...b, status: 'รอส่งมอบ' }, today: '2026-12-24' })).toContain('เหลือครบ 60')
})
it('ดาวน์ 0 / เทิร์นรถได้ไหม / ประโยคใหม่', () => {
  for (const q of ['ดาวน์ 0 ได้ไหม', 'ออกรถดาวน์ 0 ได้ไหม', 'ฟรีดาวน์ได้ไหม', 'ไม่มีเงินดาวน์ออกรถได้ไหม']) expect(howtoAsk(q), q).toBe('zerodown')
  for (const q of ['เทิร์นรถได้ไหม', 'เอารถเก่ามาเทิร์นได้ไหม', 'รับเทิร์นไหม']) expect(howtoAsk(q), q).toBe('oldcar')
  for (const k of ['zerodown', 'oldcar']) expect(howtoText(k).length).toBeGreaterThan(50)
  const n = { 'S05 สีไหนได้เร็วสุด': 'รถว่าง S05', 'แฟ้มมานะ': 'มานะส่งเอกสารอะไรมาบ้าง', 'มานะเงียบไป 3 วันแล้วทำไงดี': 'ข้อมูลมานะ', 'ไฟแนนซ์ใครไม่ผ่านบ้าง': 'ใครไฟแนนซ์ไม่ผ่าน', 'วันนี้โทรหาใครดี': 'วันนี้ต้องโทรหาใครบ้าง' }
  for (const q of ['เอกสารยื่นไฟแนนซ์มีอะไรบ้าง', 'เอกสารซื้อสดมีอะไรบ้าง', 'เอกสารจองรถมีอะไรบ้าง', 'เอกสารฟรีแลนซ์มีอะไรบ้าง', 'เอกสารพนักงานประจำมีอะไรบ้าง', 'เอกสารเจ้าของกิจการมีอะไรบ้าง']) expect(normalizeQuery(q), q).not.toContain('ส่งเอกสารอะไรมา')
  for (const [a, b] of Object.entries(n)) expect(normalizeQuery(a), a).toBe(b)
})
