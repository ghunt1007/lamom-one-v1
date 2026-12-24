import { describe, it, expect } from 'vitest'
import { parseLineCommand, parseTdBooking, buildPlannedFollowupFields } from './daily-report.js'
import { extractThaiTime } from './thaiClock.js'
import { parseNoAnswer } from './noAnswerCmd.js'
describe('v1.0.1996 LINE: time words, no-space names, no-answer', () => {
  it('extractThaiTime', () => {
    expect(extractThaiTime('วิภา พรุ่งนี้ 10 โมง')).toEqual({ time: '10:00', text: 'วิภา พรุ่งนี้' })
    expect(extractThaiTime('x บ่าย 2')?.time).toBe('14:00')
    expect(extractThaiTime('x บ่ายสองโมง')?.time).toBe('14:00')
    expect(extractThaiTime('x 4 โมงเย็น')?.time).toBe('16:00')
    expect(extractThaiTime('x เที่ยงครึ่ง')?.time).toBe('12:30')
    expect(extractThaiTime('x 10.30น.')?.time).toBe('10:30')
    expect(extractThaiTime('วิภา 12.11')).toBeNull() // วันที่ ไม่ใช่เวลา
    expect(extractThaiTime('วิภา พรุ่งนี้')).toBeNull()
  })
  it('plan with time / no space', () => {
    expect(parseLineCommand('นัด วิภา พรุ่งนี้ 10 โมง')).toEqual({ type: 'plan', q: 'วิภา', when: 'พรุ่งนี้', time: '10:00' })
    expect(parseLineCommand('นัดวิภา พรุ่งนี้')).toEqual({ type: 'plan', q: 'วิภา', when: 'พรุ่งนี้' })
    expect(parseLineCommand('นัด วิภา 28/10').type).toBe('plan')
    expect(parseLineCommand('นัดพรุ่งนี้มีใครบ้าง').type).not.toBe('plan')
    expect(parseLineCommand('นัดวันนี้').type).not.toBe('plan')
  })
  it('follow-up keeps time', () => {
    const f = buildPlannedFollowupFields({ id: 'c1', firstName: 'วิภา' }, { dueDate: '2026-12-08', salesperson: 'A', now: '2026-12-07T00:00:00Z', time: '10:00' })
    expect(f.time).toEqual({ stringValue: '10:00' })
    expect(buildPlannedFollowupFields({ id: 'c1' }, { dueDate: '2026-12-08', salesperson: 'A', now: '2026-12-07T00:00:00Z' }).time).toBeUndefined()
  })
  it('test drive spoken time', () => {
    expect(parseTdBooking('นัดทดลองขับ สมชาย พรุ่งนี้ บ่าย 2')).toEqual({ q: 'สมชาย', when: 'พรุ่งนี้', time: '14:00' })
    expect(parseTdBooking('นัดทดลองขับ สมชาย พรุ่งนี้ 14:00')?.time).toBe('14:00')
    expect(parseTdBooking('นัดทดลองขับ สมชาย พรุ่งนี้')?.time).toBe('10:00')
    expect(parseTdBooking('นัดทดลองขับ สมชาย พรุ่งนี้ 25:00')).toBeNull()
  })
  it('find without space', () => {
    expect(parseLineCommand('หาวิภา')).toEqual({ type: 'find', q: 'วิภา' })
    expect(parseLineCommand('หาเบอร์').type).not.toBe('find')
    expect(parseLineCommand('หาลูกค้า').type).not.toBe('find')
  })
  it('no answer', () => {
    expect(parseLineCommand('วิภาไม่รับสาย')).toEqual({ type: 'noanswer', q: 'วิภา' })
    expect(parseNoAnswer('โทรหาวิภาแล้ว ไม่รับสาย')).toEqual({ q: 'วิภา' })
    expect(parseNoAnswer('ไม่รับสาย 0812345678')).toEqual({ q: '0812345678' })
    expect(parseLineCommand('ลูกค้าที่ไม่รับสาย').type).toBe('ops')
    expect(parseNoAnswer('ใครไม่รับสาย')).toBeNull()
  })
})

import { parseThaiDue } from './daily-report.js'
describe('v1.0.2003 weekdays + name-first temperature', () => {
  it('weekday due dates (2026-12-07 is Monday)', () => {
    expect(parseThaiDue('เสาร์นี้', '2026-12-07')).toBe('2026-12-12')
    expect(parseThaiDue('วันจันทร์', '2026-12-07')).toBe('2026-12-14')
    expect(parseThaiDue('ศุกร์หน้า', '2026-12-07')).toBe('2026-12-18')
    expect(parseThaiDue('สัปดาห์หน้า', '2026-12-07')).toBe('2026-12-14')
    expect(parseThaiDue('สิ้นเดือน', '2026-12-07')).toBe('2026-12-31')
    expect(parseThaiDue('วันพฤหัสบดี', '2026-12-07')).toBe('2026-12-10')
  })
  it('plan with weekday', () => {
    expect(parseLineCommand('นัดวิภาวันเสาร์')).toEqual({ type: 'plan', q: 'วิภา', when: 'วันเสาร์' })
    expect(parseLineCommand('นัดวิภา เสาร์นี้ บ่าย 2')).toEqual({ type: 'plan', q: 'วิภา', when: 'เสาร์นี้', time: '14:00' })
  })
  it('name-first temperature', () => {
    expect(parseLineCommand('วิภา hot')).toEqual({ type: 'temp', temp: 'hot', q: 'วิภา' })
    expect(parseLineCommand('วิภาร้อน')).toEqual({ type: 'temp', temp: 'hot', q: 'วิภา' })
    expect(parseLineCommand('อากาศร้อน').type).not.toBe('temp')
    expect(parseLineCommand('แอร์ร้อน').type).not.toBe('temp')
    expect(parseLineCommand('ลูกค้า hot').type).toBe('ops')
  })
})

describe('v1.0.2004 implicit test-drive booking', () => {
  it('parses without นัด', () => {
    expect(parseLineCommand('ทดลองขับ วิภา พรุ่งนี้ 14:00')).toEqual({ type: 'tdbook', q: 'วิภา', when: 'พรุ่งนี้', time: '14:00' })
    expect(parseLineCommand('วิภามาทดลองขับพรุ่งนี้บ่ายสอง')).toEqual({ type: 'tdbook', q: 'วิภา', when: 'พรุ่งนี้', time: '14:00' })
    expect(parseLineCommand('วิภาจะมาลองขับเสาร์นี้ 10 โมง')).toEqual({ type: 'tdbook', q: 'วิภา', when: 'เสาร์นี้', time: '10:00' })
  })
  it('questions stay lists', () => {
    expect(parseLineCommand('ทดลองขับพรุ่งนี้').type).toBe('testdrive')
    expect(parseLineCommand('ใครมาทดลองขับวันนี้').type).toBe('testdrive')
    expect(parseLineCommand('ลูกค้ามาทดลองขับพรุ่งนี้').type).toBe('testdrive')
    expect(parseLineCommand('ทดลองขับ วันนี้ มีใครบ้าง').type).toBe('testdrive')
  })
})

describe('v1.0.2008 send-quote phrasing', () => {
  it('ส่งใบเสนอ วิภา → show text', () => {
    expect(parseLineCommand('ส่งใบเสนอ วิภา')).toMatchObject({ type: 'quoteresult', act: 'show', q: 'วิภา' })
    expect(parseLineCommand('ส่งใบเสนอให้วิภา')).toMatchObject({ type: 'quoteresult', act: 'show', q: 'วิภา' })
    expect(parseLineCommand('ส่งใบเสนอ วิภา แล้ว')).toMatchObject({ act: 'sent' })
    expect(parseLineCommand('ส่งใบเสนอให้ลูกค้า').type).toBe('quote')
  })
})

describe('v1.0.2010 rank/target/no-quote phrasing', () => {
  it('routes', () => {
    expect(parseLineCommand('เป้าฉัน').type).toBe('mystats')
    expect(parseLineCommand('ฉันอยู่อันดับที่เท่าไหร่').type).toBe('board')
    expect(parseLineCommand('เดือนนี้ใครส่งมอบเยอะสุด').type).toBe('board')
    expect(parseLineCommand('ใครยังไม่ได้ใบเสนอ')).toMatchObject({ type: 'ops', kind: 'noquote' })
    expect(parseLineCommand('ลูกค้าที่ต้องส่งใบเสนอ')).toMatchObject({ type: 'ops', kind: 'noquote' })
    expect(parseLineCommand('ใบเสนอที่ยังไม่ส่ง')).toMatchObject({ type: 'quote' })
  })
})

describe('v1.0.2014 no-space note', () => {
  it('จดวิภา …', () => {
    expect(parseLineCommand('จดวิภา ชอบสีขาว')).toEqual({ type: 'note', words: ['วิภา', 'ชอบสีขาว'] })
    expect(parseLineCommand('จดทะเบียนวิภา เสร็จแล้ว').type).not.toBe('note')
  })
})

import { parseQuoteCreate, quoteRecordFromLine } from '../src/utils/quoteLineCmd.js'
describe('v1.0.2018 baht down payment', () => {
  it('parses ดาวน์ 2 แสน', () => {
    expect(parseQuoteCreate('ออกใบเสนอ วิภา S07 ลด 3 หมื่น ดาวน์ 2 แสน 72 งวด')).toEqual({ words: 'วิภา S07', discount: 30000, downPct: null, months: 72, downAmount: 200000 })
    expect(parseQuoteCreate('ออกใบเสนอ วิภา S07 ดาวน์ 150k').downAmount).toBe(150000)
    expect(parseQuoteCreate('ออกใบเสนอ วิภา S07 ดาวน์ 20%')).toMatchObject({ downPct: 20 })
    expect(parseQuoteCreate('ออกใบเสนอ วิภา S07 ดาวน์ 20')).toMatchObject({ downPct: 20 }) // (v1.0.2964) เลขสองหลักไม่มีหน่วย = %
  })
  it('uses the amount', () => {
    const r = quoteRecordFromLine({ v: { brand: 'DEEPAL', model: 'S07', price: 1000000 }, downAmount: 200000, months: 60, rate: 2.5, today: '2026-12-07' })
    expect(r.downPayment).toBe(200000)
    expect(quoteRecordFromLine({ v: { price: 1000000 }, downAmount: 2000000, rate: 2.5, today: 'x' })).toBeNull()
  })
})

describe('implicit showroom booking + arrive (v1.0.2025)', async () => {
  const { parseLineCommand: P } = await import('./daily-report.js')
  it('books', () => {
    expect(P('วิภาจะมาโชว์รูมพรุ่งนี้ 10 โมง')).toMatchObject({ type: 'tdbook', q: 'วิภา', when: 'พรุ่งนี้', time: '10:00', kind: 'show' })
    expect(P('วิภาจะเข้ามาเซ็นสัญญาพรุ่งนี้บ่าย 2')).toMatchObject({ type: 'tdbook', time: '14:00', purpose: 'ปิดดีล / เซ็นสัญญา' })
    expect(P('วิภาจะมาดูรถเสาร์นี้')).toMatchObject({ type: 'tdbook', when: 'เสาร์นี้' })
    expect(P('ลูกค้าจะมาดูรถพรุ่งนี้กี่คน').type).not.toBe('tdbook')
    expect(P('วิภามาดูรถแล้ว')).toMatchObject({ type: 'apptarrive', act: 'arrived', q: 'วิภา' })
  })
})

describe('hot without follow-up (v1.0.2028)', async () => {
  const { parseLineCommand: P } = await import('./daily-report.js')
  const { noFollowupAnswer } = await import('../src/utils/opsQuestions.js')
  it('routes + filters', () => {
    expect(P('ลูกค้า hot ที่ยังไม่มีนัด')).toMatchObject({ type: 'ops', kind: 'nofu', spec: { hot: true } })
    const cs = [{ id: 'a', firstName: 'ร้อน', stage: 'lead', temperature: 'hot' }, { id: 'b', firstName: 'อุ่น', stage: 'lead', temperature: 'warm' }]
    const r = noFollowupAnswer(cs, [], { today: '2026-12-07', hot: true })
    expect(r.n).toBe(1); expect(r.text).toContain('HOT')
    expect(noFollowupAnswer(cs, [], { today: '2026-12-07' }).n).toBe(2)
  })
})

describe('appt phrasing (v1.0.2032)', async () => {
  const { parseLineCommand: P } = await import('./daily-report.js')
  it('parses', () => {
    expect(P('นัดวิภาทดลองขับเสาร์นี้')).toMatchObject({ type: 'tdbook', q: 'วิภา', when: 'เสาร์นี้' })
    expect(P('เลื่อนทดลองขับวิภาไปอาทิตย์')).toMatchObject({ type: 'apptchange', act: 'move', kind: 'td', q: 'วิภา' })
    expect(P('ยกเลิกนัดวิภา')).toMatchObject({ type: 'apptchange', act: 'cancel', q: 'วิภา' })
    expect(P('ยกเลิกทดลองขับวิภา')).toMatchObject({ type: 'apptchange', act: 'cancel', kind: 'td', q: 'วิภา' })
    expect(P('ยกเลิกจอง').type).not.toBe('apptchange')
  })
})

describe('interest verbs (v1.0.2033)', async () => {
  const { parseInterest } = await import('./interestCmd.js')
  it('parses', () => {
    expect(parseInterest('วิภาอยากได้ S07')).toEqual({ q: 'วิภา', model: 'S07' })
    expect(parseInterest('วิภาเปลี่ยนใจไป S05')).toEqual({ q: 'วิภา', model: 'S05' })
    expect(parseInterest('วิภาอยากได้รถไฟฟ้า')).toBeNull()
  })
})

describe('dueFromStory / splitNameFirst (v1.0.2034)', async () => {
  const { dueFromStory, splitNameFirst } = await import('./daily-report.js')
  it('works', () => {
    expect(dueFromStory('ขอเวลาคิด 3 วัน', '2026-12-07')).toBe('2026-12-10')
    expect(dueFromStory('จะมาจองเสาร์นี้', '2026-12-07')).toBe('2026-12-12')
    expect(dueFromStory('รอเงินเดือน', '2026-12-07')).toBeNull()
    const cs = [{ id: 'a', firstName: 'วิภา', lastName: 'ทดสอบ' }, { id: 'b', firstName: 'ดี' }]
    expect(splitNameFirst('วิภา ทดสอบ ขอคุยกับแฟนก่อน', cs)).toMatchObject({ rest: 'ขอคุยกับแฟนก่อน' })
    expect(splitNameFirst('ดีครับวันนี้', cs)).toBeNull()
    expect(splitNameFirst('วิภาครับ', cs)).toBeNull()
  })
})

describe('sent-info as LINE contact (v1.0.2036)', async () => {
  const { parseCallDone } = await import('./callDoneCmd.js')
  it('parses', () => {
    expect(parseCallDone('ส่งโปรให้วิภาแล้ว')).toMatchObject({ q: 'วิภา', via: 'line', note: 'ส่งโปรแล้ว' })
    expect(parseCallDone('ส่งราคาให้วิภาแล้ว นัดพรุ่งนี้')).toMatchObject({ when: 'พรุ่งนี้' })
    expect(parseCallDone('ส่งโปรให้ลูกค้าแล้ว')).toBeNull()
  })
})

describe('seller phrasing (v1.0.2038)', async () => {
  const { parseLineCommand: P } = await import('./daily-report.js')
  it('routes', () => {
    expect(P('งานของบี')).toMatchObject({ type: 'sellerbrief', what: 'tasks', who: 'บี' })
    expect(P('บีเดือนนี้ได้กี่คัน')).toMatchObject({ type: 'sellerbrief', what: 'stats', who: 'บี' })
    expect(P('ฉันเดือนนี้ได้กี่คัน').type).toBe('mystats')
    expect(P('ใครได้กี่คัน').type).toBe('board')
    expect(P('เปรียบเทียบเซลส์').type).toBe('board')
  })
})

describe('inbound contact (v1.0.2041)', async () => {
  const { parseCallDone } = await import('./callDoneCmd.js')
  it('parses', () => {
    expect(parseCallDone('วิภาโทรมาถามราคา S07')).toMatchObject({ q: 'วิภา', via: 'call', model: 'S07' })
    expect(parseCallDone('วิภาทักไลน์มาถามโปร')).toMatchObject({ q: 'วิภา', via: 'line' })
    expect(parseCallDone('ลูกค้าโทรมา')).toBeNull()
  })
})

describe('polite call-done (v1.0.2042)', async () => {
  const { parseCallDone } = await import('./callDoneCmd.js')
  it('parses', () => {
    expect(parseCallDone('โทรแล้วค่ะ วิภา')).toMatchObject({ q: 'วิภา' })
    expect(parseCallDone('โทร แล้ว วิภา')).toMatchObject({ q: 'วิภา' })
  })
})

describe('quote show no-space (v1.0.2047)', async () => {
  const { parseLineCommand: P } = await import('./daily-report.js')
  it('routes', () => {
    expect(P('ใบเสนอวิภา')).toMatchObject({ type: 'quoteresult', act: 'show', q: 'วิภา' })
    expect(P('ใบเสนอค้าง').type).toBe('quote')
    expect(P('ใบเสนอราคา').type).toBe('quote')
  })
})
