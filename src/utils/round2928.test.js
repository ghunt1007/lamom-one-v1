import { describe, it, expect } from 'vitest'
import { parseDeliverySet } from './deliverySet.js'
import { bookingsViaCustomer, pickBookingsForTrack } from './bookingShare.js'
import { parseLamiCommand } from './lamiCommands.js'
import { custAsk } from './custAsk.js'
import { normalizeQuery } from './queryNormalize.js'
import { maybeModelQuestion } from './modelQuestions.js'
import { parseTradeInCmd } from './namePhrase.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const T = '2026-12-24' // พฤหัส
describe('v1.0.2928 ลงวันส่งมอบจาก LINE', () => {
  it('อ่านชื่อ วัน เวลา', () => {
    expect(parseDeliverySet('นัดส่งมอบวิภา จันทร์นี้ 10 โมง', T)).toEqual({ q: 'วิภา', date: '2026-12-28', time: '10:00' })
    expect(parseDeliverySet('เลื่อนส่งมอบมานะไป 30/12 บ่ายสอง', T)).toEqual({ q: 'มานะ', date: '2026-12-30', time: '14:00' })
    expect(parseDeliverySet('นัดรับรถมานะ ทดสอบพรุ่งนี้', T)).toEqual({ q: 'มานะ ทดสอบ', date: '2026-12-25', time: '' })
    expect(parseDeliverySet('เลื่อนส่งมอบ BK-1005 เป็น 31/12', T)).toEqual({ q: 'BK-1005', date: '2026-12-31', time: '' })
  })
  it('คำถามและรายการไม่ใช่คำสั่ง', () => {
    for (const t of ['นัดส่งมอบวันจันทร์', 'นัดส่งมอบสัปดาห์นี้มีใครบ้าง', 'นัดส่งมอบพรุ่งนี้', 'ส่งมอบวิภาแล้ว', 'วิภาขอเลื่อนรับรถ']) expect(parseDeliverySet(t, T)).toBe(null)
    expect(parseLineCommand('นัดส่งมอบวันจันทร์')).toMatchObject({ kind: 'delivery' })
    expect(parseLineCommand('มานะอยากเลื่อนรับรถไปวันจันทร์').type).toBe('note')
  })
  it('จองในชื่อคนอื่น → โยงด้วยรหัสลูกค้า/เบอร์ เฉพาะเจอลูกค้าคนเดียว', () => {
    const cs = [{ id: 'c1', firstName: 'มาลี', phone: '081-111-1111' }, { id: 'c2', firstName: 'นิด', phone: '0822222222' }, { id: 'c3', firstName: 'นิด', phone: '0833333333' }]
    const bs = [{ id: 'b1', custName: 'สมชาย ใจดี', phone: '0811111111', status: 'รอส่งมอบ' }, { id: 'b2', custName: 'อื่น', customerId: 'c9', phone: '0811111111', status: 'รอส่งมอบ' }]
    expect(bookingsViaCustomer(bs, cs, 'มาลี').map(b => b.id)).toEqual(['b1'])
    expect(bookingsViaCustomer(bs, cs, 'นิด')).toEqual([])
  })
  it('พิมพ์ชื่อเต็ม = คนนั้น ไม่ถามซ้ำ', () => {
    const bs = [{ id: 1, custName: 'มานะ ทดสอบ5', status: 'รอส่งมอบ' }, { id: 2, custName: 'มานะ ทดสอบ53', status: 'รอส่งมอบ' }]
    expect(pickBookingsForTrack(bs, 'มานะ ทดสอบ5').map(b => b.id)).toEqual([1])
  })
})
describe('v1.0.2928 ประโยคหน้าร้าน', () => {
  it('พร้อมโอน/จะโอน ไม่ใช่โอนแล้ว', () => {
    expect(parseLineCommand('วิภาพร้อมโอนเงินจองวันนี้').type).toBe('none')
    expect(normalizeQuery('วิภาพร้อมโอนเงินจองวันนี้')).toBe('วิภาพร้อมโอนเงินจองวันนี้')
    expect(parseLineCommand('วิภาโอนเงินจองแล้ว')).toMatchObject({ type: 'quoteresult', act: 'accept', q: 'วิภา' })
  })
  it('รถเก่า + รุ่น → บันทึกได้ในกดเดียว · ไม่เอารถใหม่มาใส่เป็นรถเก่า', () => {
    const c = [{ id: 'm', firstName: 'มาลี', interestedModel: 'S07' }]
    expect(parseLamiCommand(normalizeQuery('รถเก่ามาลี Vios ปี 2018'), c, T)[0]).toMatchObject({ kind: 'facts', facts: { trade: { car: 'Vios', year: 2018 } } })
    expect(parseTradeInCmd('มาลีจะเทิร์นรถกับ S07').car).toBe('')
    expect(parseLamiCommand('มาลีมีรถเก่ามาเทิร์น', c, T)[0].kind).toBe('tradein')
  })
  it('คำถาม', () => {
    expect(parseLineCommand('วิภาเปลี่ยนใจเอาสีดำ')).toEqual({ type: 'setpref', q: 'วิภา', color: 'ดำ' })
    expect(custAsk(normalizeQuery('รถวิภาเลขถังอะไร'))).toEqual({ who: 'วิภา', topic: 'vin' })
    expect(custAsk('วิภาจ่ายไปแล้วเท่าไหร่')).toEqual({ who: 'วิภา', topic: 'pay' })
    expect(normalizeQuery('S05 ประกันกี่ปี')).toBe('S05 รับประกันกี่ปี')
    expect(maybeModelQuestion('ค่าบำรุงรักษา S07 เท่าไหร่')).toBe(false)
    expect(parseLineCommand('วิภาเงินเดือน 35000 ผ่อนไหวไหม').type).toBe('budget')
    expect(parseLineCommand('เดือนนี้ฉันได้กี่คัน').type).toBe('mystats')
  })
})
