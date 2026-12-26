import { describe, it, expect } from 'vitest'
import { parseOpsSpec, bodyWord, bodyOfModelFn, leadModelAnswer, testDriveAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { deliveryAnswer as oqDelivery } from './opsQuestions.js'
import { parseQuoteSpec } from './quoteQuestions.js'
import { VEHICLES } from '../data/vehicleList.js'

const ask = q => parseOpsSpec(normalizeQuery(q))

describe('v1.0.3148 คำถามงานขายรายวัน', () => {
  it('ใบเสนอราคาวันนี้กี่ใบ = นับใบที่ออกวันนี้', () => {
    expect(parseQuoteSpec('ใบเสนอราคาวันนี้กี่ใบ')).toMatchObject({ focus: 'outcome', day: true })
    expect(parseQuoteSpec('ใบเสนอราคาที่ออกวันนี้')).toMatchObject({ focus: 'outcome', day: true })
    expect(parseQuoteSpec('ใบเสนอราคาเดือนนี้กี่ใบ')).toMatchObject({ focus: 'outcome', month: true })
  })
  it('เอกสารไฟแนนซ์ที่ยังขาด = รายชื่อลูกค้าที่เอกสารยังไม่ครบ', () => {
    expect(normalizeQuery('เอกสารไฟแนนซ์ที่ยังขาด')).toBe('ลูกค้าที่ยังขาดเอกสาร')
    expect(normalizeQuery('เอกสารที่สมชายยังขาด')).toBe('สมชายยังขาดเอกสารอะไร')
  })
  it('คนที่ยังไม่อัปเดตสถานะลูกค้า = ทีมที่ยังไม่บันทึกวันนี้', () => {
    expect(ask('คนที่ยังไม่อัปเดตสถานะลูกค้า')).toMatchObject({ kind: 'calls', day: 'today', team: true })
    expect(ask('เซลส์ที่ยังไม่ได้อัพเดทลูกค้า')).toMatchObject({ kind: 'calls', team: true })
  })
  it('สนใจ SUV / เก๋ง / กระบะ = ประเภทตัวถัง', () => {
    expect(ask('ลูกค้าที่สนใจรถเก๋ง')).toMatchObject({ kind: 'leadmodel', model: 'เก๋ง' })
    expect(ask('ใครสนใจกระบะ')).toMatchObject({ kind: 'leadmodel', model: 'กระบะ' })
    expect(bodyWord('SUV')).toBe('suv')
    expect(bodyWord('S07')).toBe('')
    const f = bodyOfModelFn(VEHICLES)
    expect(f('DEEPAL S07')).toBe('suv')
    expect(f('L07')).toBe('sedan')
    const cs = [{ firstName: 'ก', stage: 'lead', interestedModel: 'DEEPAL S07', temperature: 'hot' }, { firstName: 'ข', stage: 'lead', interestedModel: 'DEEPAL L07' }]
    const r = leadModelAnswer(cs, { model: 'SUV', bodyOf: f })
    expect(r.n).toBe(1); expect(r.text).toContain('DEEPAL S07')
    expect(leadModelAnswer(cs, { model: 'เก๋ง', bodyOf: f }).text).toContain('L07')
    expect(leadModelAnswer(cs, { model: 'S07' }).n).toBe(1)
  })
})

import { stockLineAnswer } from './stockList.js'
describe('v1.0.3149 LINE สต็อกตามสี', () => {
  it('ไม่มีรถสีนั้น ตอบว่าไม่มีรถสีนั้น (ไม่ใช่ "รุ่น สีขาว")', () => {
    const t = stockLineAnswer([{ id: 'v1', model: 'DEEPAL S07', color: 'ดำ', status: 'available' }], { q: 'สีขาว' })
    expect(String(t.text ?? t)).toContain('ไม่มีรถสีขาว')
  })
})

import { topModelAnswer } from './opsQuestions.js'
describe('v1.0.3149 รุ่นขายดีเดือนนี้ ยังไม่มีใบจอง', () => {
  it('ใช้ 90 วันล่าสุดแทน', () => {
    const r = topModelAnswer([{ id: 'b1', bookingDate: '2026-11-20', model: 'DEEPAL S07', status: 'จองแล้ว' }], { today: '2026-12-25', period: 'month' })
    expect(r.text).toContain('ดู 90 วันล่าสุดแทน'); expect(r.text).toContain('S07')
    expect(topModelAnswer([], { today: '2026-12-25', period: 'month' }).text).toBe('ยังไม่มีใบจอง เดือนนี้')
  })
})

import { yearIncomeAsk, yearIncomeText, isIncomeQuestion } from './incomeBrief.js'
describe('v1.0.3149 รายได้ทั้งปี / ทดลองงาน / เตือนเช็คระยะ', () => {
  it('yearIncomeAsk', () => {
    expect(yearIncomeAsk('รายได้ปีนี้เท่าไหร่')).toEqual({ prev: false })
    expect(yearIncomeAsk('ค่าคอมปีที่แล้ว')).toEqual({ prev: true })
    expect(yearIncomeAsk('รายได้ศูนย์บริการปีนี้')).toBe(null)
    expect(yearIncomeAsk('รายได้เดือนนี้')).toBe(null)
    expect(isIncomeQuestion('รายได้ปีนี้เท่าไหร่')).toBe(false)
  })
  it('yearIncomeText รวมรายเดือน', () => {
    const b = (d, inc) => ({ id: d, salesName: 'วิภา', status: 'ส่งมอบแล้ว', deliveryDate: d, bookingDate: d, margin: inc })
    const t = yearIncomeText([b('2026-03-10', 20000), b('2026-11-02', 30000)], '2026-12-25', { scope: 'ทั้งโชว์รูม' })
    expect(t).toContain('รายได้ปี 2569')
    expect(yearIncomeText([], '2026-12-25')).toContain('ยังไม่มีรถส่งมอบ')
  })
  it('aliases', () => {
    expect(ask('พนักงานที่ครบทดลองงาน')).toMatchObject({ kind: 'hrdue' })
    expect(ask('ลูกค้าที่ต้องโทรเตือนเช็คระยะ')).toMatchObject({ kind: 'reminder' })
  })
})

import { parseLamiCommand } from './lamiCommands.js'
import { parseBookingListSpec } from './bookingQuestions.js'
describe('v1.0.3151 คำสั่งในแผง LAMI', () => {
  const cs = [{ id: 'cu5', firstName: 'มาลี', lastName: 'ใจงาม', stage: 'pp' }]
  it('"บันทึกว่ามาลี…" ไม่ถูกแปลงเป็นคำถามดูโน้ต', () => {
    expect(normalizeQuery('บันทึกว่ามาลีชอบสีขาว')).not.toContain('คุยอะไรไว้')
    expect(normalizeQuery('บันทึกมาลี')).toBe('มาลีคุยอะไรไว้')
    expect(parseLamiCommand('บันทึกว่ามาลีชอบสีขาว', cs, '2026-12-25')[0]).toMatchObject({ kind: 'note', text: 'ชอบสีขาว' })
  })
  it('"ยื่นไฟแนนซ์มาลีกับกสิกร" = คำสั่งยื่น พร้อมธนาคาร ไม่ใช่รายการใบจอง', () => {
    expect(parseBookingListSpec('ยื่นไฟแนนซ์มาลีกับกสิกร')).toBe(null)
    expect(parseBookingListSpec('ใบจองกสิกร')).toMatchObject({ finCo: { name: 'กสิกร' } })
    expect(parseLamiCommand('ยื่นไฟแนนซ์มาลีกับกสิกร', cs, '2026-12-25')[0]).toMatchObject({ kind: 'finapply', bank: 'กสิกร' })
  })
})

import { parseDeliverySet } from './deliverySet.js'
import { parsePromoForCust } from './namePhrase.js'
describe('v1.0.3152 LINE คำสั่งส่งมอบ/ส่งโปร', () => {
  it('"ส่งมอบรถมาลีวันที่ 30" = นัดส่งมอบ', () => {
    expect(parseDeliverySet('ส่งมอบรถมาลีวันที่ 30', '2026-12-25')).toMatchObject({ q: 'มาลี', date: '2026-12-30' })
    expect(parseDeliverySet('ส่งมอบรถมาลีแล้ว', '2026-12-25')).toBe(null)
    expect(parseDeliverySet('ส่งมอบวันนี้', '2026-12-25')).toBe(null)
  })
  it('"ส่งโปรให้มาลีทางไลน์" ตัดช่องทางออกจากชื่อ', () => {
    expect(parsePromoForCust('ส่งโปรให้มาลีทางไลน์')).toEqual({ q: 'มาลี' })
  })
})

import { custAsk } from './custAsk.js'
describe('v1.0.3153 ถามเรื่องลูกค้ารายคน', () => {
  it('custAsk หัวข้อใหม่', () => {
    expect(custAsk('มาลีขั้นต่อไปต้องทำอะไร')).toEqual({ who: 'มาลี', topic: 'next' })
    expect(custAsk('มาลีนัดครั้งต่อไปเมื่อไหร่')).toEqual({ who: 'มาลี', topic: 'appt' })
    expect(custAsk('มาลีไฟแนนซ์ไหน')).toEqual({ who: 'มาลี', topic: 'fin' })
    expect(custAsk('มาลีมัดจำเท่าไหร่')).toEqual({ who: 'มาลี', topic: 'pay' })
    expect(custAsk('ไฟแนนซ์ไหนผ่านง่าย')).toBe(null)
  })
  it('"มาลีจ่ายมัดจำเท่าไหร่" ไม่กลายเป็น "จ่ายจ่าย"', () => {
    expect(normalizeQuery('มาลีจ่ายมัดจำเท่าไหร่')).toBe('มาลีจ่ายมาเท่าไหร่')
  })
})

describe('v1.0.3155 คำถามการตลาด', () => {
  it('โพสต์/คอนเทนต์', () => {
    expect(ask('โพสต์วันนี้ต้องลงอะไร')).toMatchObject({ kind: 'duty', m: 'post', day: { add: 0 } })
    expect(ask('คอนเทนต์ที่ต้องทำสัปดาห์นี้')).toMatchObject({ kind: 'duty', m: 'post', day: { week: 1 } })
  })
  it('ลีดตอบช้า / ลีดจากเว็บไซต์ / งบการตลาด', () => {
    expect(ask('ลีดที่ตอบช้า')).toMatchObject({ kind: 'leadspeed' })
    expect(ask('ลีดจากเว็บไซต์')).toMatchObject({ kind: 'newcust', source: 'website', period: 'month' })
    expect(ask('งบการตลาดเหลือเท่าไหร่')).toMatchObject({ kind: 'mktspend' })
    expect(custAsk('งบการตลาดเหลือเท่าไหร่')).toBe(null)
    expect(custAsk('มาลีงบเท่าไหร่')).toEqual({ who: 'มาลี', topic: 'budget' })
  })
})

describe('v1.0.3156 คำถามพนักงาน/HR', () => {
  it('วันลาของฉัน / OT ของฉัน', () => {
    expect(ask('วันลาฉันเหลือกี่วัน')).toEqual({ kind: 'myleave' })
    expect(ask('ผมเหลือวันลากี่วัน')).toEqual({ kind: 'myleave' })
    expect(ask('OT ฉันเดือนนี้')).toMatchObject({ kind: 'otsum', prev: false })
    expect(ask('ใครยังเหลือพักร้อน')).toEqual({ kind: 'annualleft' })
  })
  it('ใบเตือน / พนักงานใหม่', () => {
    expect(ask('ใบเตือนพนักงาน')).toEqual({ kind: 'warnings' })
    expect(ask('ใครเข้างานใหม่เดือนนี้')).toEqual({ kind: 'staffcount' })
  })
  it('ประกันสังคม/ภาษีเดือนนี้ = ยอดนำส่ง · ไม่มีช่วงเวลา = กำหนดยื่น', () => {
    expect(ask('ประกันสังคมเดือนนี้')).toMatchObject({ kind: 'payroll', focus: 'sso' })
    expect(ask('ภาษีหัก ณ ที่จ่ายเดือนนี้')).toMatchObject({ kind: 'payroll', focus: 'tax' })
    expect(ask('ประกันสังคม')).toEqual({ kind: 'taxdue' })
  })
  it('เงินเดือน / โบนัส / เงินเดือนสูงสุด', () => {
    expect(ask('เงินเดือนเดือนนี้')).toEqual({ kind: 'payroll', prev: false })
    expect(ask('เงินเดือนฉันเดือนนี้')).toEqual({ kind: 'payroll', prev: false })
    expect(ask('ใครได้โบนัสเดือนนี้')).toEqual({ kind: 'payroll', prev: false, focus: 'bonus' })
    expect(ask('ใครเงินเดือนสูงสุด')).toEqual({ kind: 'payroll', prev: false, focus: 'top' })
  })
  it('payrollAnswer focus bonus/top', async () => {
    const { payrollAnswer } = await import('./opsQuestions.js')
    const rows = [{ month: '2026-12', staffName: 'ก', base: 20000, bonus: 3000 }, { month: '2026-12', staffName: 'ข', base: 30000 }]
    expect(payrollAnswer(rows, { month: '2026-12', focus: 'bonus' }).text).toContain('ก ฿3,000')
    const top = payrollAnswer(rows, { month: '2026-12', focus: 'top' }).text
    expect(top.indexOf('ข')).toBeLessThan(top.indexOf('ก'))
    expect(payrollAnswer([rows[1]], { month: '2026-12', focus: 'bonus' }).text).toContain('ยังไม่มีใครได้โบนัส')
  })
  it('ตารางเวรสัปดาห์หน้า = 7 วันถัดไป', async () => {
    expect(ask('ตารางเวรสัปดาห์หน้า')).toMatchObject({ kind: 'duty', m: 'shift', day: { week: 2 } })
    const { dutyAnswer } = await import('./dutyAsk.js')
    const d = { staff: [{ id: 's1', firstName: 'เอ' }], shift_schedules: [{ staffId: 's1', date: '2026-12-29', shift: 'morning' }, { staffId: 's1', date: '2027-01-03', shift: 'morning' }], leave_requests: [] }
    const r = dutyAnswer({ m: 'shift', day: { week: 2 } }, d, '2026-12-26')
    expect(r.n).toBe(1)
  })
})

describe('v1.0.3157 คำถามศูนย์บริการ', () => {
  it('งานซ่อมค้าง = งานที่เปิดอยู่ (ไม่ใช่นัดวันนี้)', () => {
    expect(ask('งานซ่อมที่ยังไม่เสร็จ')).toMatchObject({ kind: 'service', slow: true })
    expect(ask('งานซ่อมสีที่ค้าง')).toMatchObject({ kind: 'service', slow: true })
    expect(ask('นัดเข้าศูนย์วันนี้')).toEqual({ kind: 'service', day: 'today' })
  })
  it('ไม่กลับมาเข้าศูนย์ / ค่าแรงช่าง', () => {
    expect(ask('ลูกค้าที่ไม่กลับมาเข้าศูนย์')).toEqual({ kind: 'noservice' })
    expect(ask('ค่าแรงช่างเดือนนี้')).toMatchObject({ kind: 'servicerev', prev: false })
  })
})

describe('v1.0.3157 คำถามบัญชี/การเงิน', () => {
  it('ค้างรับไฟแนนซ์ / ใบเบิกค้าง / ต้นทุนรถเดือนนี้', () => {
    expect(ask('ยอดค้างรับจากไฟแนนซ์')).toEqual({ kind: 'finpay' })
    expect(ask('ใบเบิกที่ยังไม่จ่าย')).toEqual({ kind: 'approvals', only: 'money' })
    expect(ask('ต้นทุนรถเดือนนี้')).toMatchObject({ kind: 'profit', prev: false })
  })
  it('ค่าเช่าเดือนนี้ = บอกตรงๆ ว่ายังไม่มีหมวด (ค่าเช่ารถ ไม่ใช่)', async () => {
    expect(ask('ค่าเช่าเดือนนี้')).toEqual({ kind: 'expense', cat: 'rent', prev: false })
    const { moneyMonthAnswer } = await import('./opsQuestions.js')
    expect(moneyMonthAnswer({ opex: [], today: '2026-12-26', cat: 'rent' }).text).toContain('ยังไม่มีหมวดค่าเช่า')
  })
})

describe('v1.0.3158 คำถามสต็อก', () => {
  it('รอส่งมอบ / เลขตัวถังรถเข้าวันนี้', () => {
    expect(ask('รถจองแล้วรอส่งมอบ')).toEqual({ kind: 'sboard', status: 'รอส่งมอบ' })
    expect(ask('เลขตัวถังรถที่เข้ามาวันนี้')).toEqual({ kind: 'arrived', days: 1 })
  })
  it('ถามสีรุ่นที่ไม่มีในสต็อก → บอกสีที่มีขาย', async () => {
    const sq = await import('./stockQuestions.js')
    const spec = sq.parseStockSpec('รถ ATTO 3 สีอะไรมีบ้าง', [{ model: 'Seal', color: 'ขาว', status: 'available' }], ['Atto 3', 'Seal'])
    expect(spec).toMatchObject({ missing: 'Atto 3', askColor: true })
    spec.catColors = ['Ski White', 'Surf Blue']
    expect(sq.stockAnswer({ vehicles: [], spec, today: '2026-12-26' }).text).toContain('สีที่มีขาย 2 สี: Ski White, Surf Blue')
  })
})

describe('v1.0.3159 คำถามหัวหน้าทีมขาย', () => {
  it('ลืมตาม / ลูกค้าเยอะเกิน / ประชุมเช้า / ทดลองขับเยอะสุด / สรุปเมื่อวาน / ส่งรายงาน', () => {
    expect(ask('ลูกค้าที่เซลส์ลืมตาม')).toEqual({ kind: 'nofu' })
    expect(ask('เซลส์คนไหนลูกค้าเยอะเกิน')).toEqual({ kind: 'custbyseller' })
    expect(ask('ประชุมเช้าวันนี้คุยอะไรดี')).toEqual({ kind: 'cchuddle' })
    expect(ask('ใครทดลองขับเยอะสุด')).toMatchObject({ kind: 'testdrive', day: 'month' })
    expect(ask('สรุปงานทีมเมื่อวาน')).toEqual({ kind: 'yesterday' })
    expect(ask('ใครยังไม่ได้ส่งรายงานวันนี้')).toMatchObject({ kind: 'calls', team: true })
  })
})

describe('v1.0.3160 พิมพ์เร็ว/ภาษาพูด', () => {
  it('คำพิมพ์ผิดที่เจอบ่อย', async () => {
    expect(ask('ยอดวันนี้เปนไง')).toEqual({ kind: 'daysum', day: 'today' })
    expect(ask('ยอดวันนี้เป็นยังไง')).toEqual({ kind: 'daysum', day: 'today' })
    expect(ask('นัดพรุ่งนี้มีไรบ้าง')).toMatchObject({ kind: 'apptday', day: 'tomorrow' })
    expect(normalizeQuery('สต็อคเหลือกี่คัน')).toBe('สต็อกเหลือกี่คัน')
    expect(normalizeQuery('ลูกค้า ที่ ยัง ไม่ จอง')).toBe('ลูกค้า hot ที่ยังไม่จอง')
    expect(normalizeQuery('how many cars sold this month')).toBe('เดือนนี้ส่งมอบกี่คัน')
    const { quickTypos } = await import('./queryNormalize.js')
    expect(quickTypos('ลูกค้าเยอะ')).toBe('ลูกค้าเยอะ')
    expect(quickTypos('ใครลาวันนี้อะ')).toBe('ใครลาวันนี้')
    expect(quickTypos('มาลี ใจงาม')).toBe('มาลี ใจงาม')
  })
})

describe('v1.0.3162 ปฏิทิน/แผนงาน', () => {
  it('แผนการตลาดเดือนหน้า = โพสต์ทั้งเดือนหน้า', async () => {
    expect(ask('แผนการตลาดเดือนหน้า')).toMatchObject({ kind: 'duty', m: 'post', day: { month: 2 } })
    const { dutyAnswer } = await import('./dutyAsk.js')
    const d = { content_calendar: [{ title: 'A', publishDate: '2027-01-15' }, { title: 'B', publishDate: '2026-12-30' }] }
    const r = dutyAnswer({ m: 'post', day: { month: 2 } }, d, '2026-12-26')
    expect(r.n).toBe(1); expect(r.text).toContain('A')
    expect(dutyAnswer({ m: 'post', day: { month: 1 } }, d, '2026-12-26').n).toBe(1)
  })
  it('ของขวัญลูกค้า / ตารางเวรเดือนนี้', () => {
    expect(ask('ของขวัญที่ต้องส่งลูกค้า')).toEqual({ kind: 'giftprep' })
    expect(ask('ตารางเวรเดือนนี้')).toMatchObject({ kind: 'duty', m: 'shift', day: { month: 1 } })
    expect(normalizeQuery('ปฏิทินพรุ่งนี้มีอะไร')).toBe('งานที่ต้องทำพรุ่งนี้')
    expect(normalizeQuery('ประชุมสัปดาห์นี้')).toBe('ตารางงานฉันสัปดาห์นี้')
  })
})

describe('v1.0.3163 ข้อมูล/เอกสาร', () => {
  it('ข้อมูลไม่ครบ / ไม่มีที่มา / สำเนาบัตร', () => {
    expect(ask('ข้อมูลที่ยังไม่ครบ')).toEqual({ kind: 'datacheck' })
    expect(ask('ลูกค้าที่ไม่มีที่มา')).toEqual({ kind: 'datacheck' })
    expect(normalizeQuery('สำเนาบัตรประชาชนมาลีมีหรือยัง')).toBe('เอกสารของมาลีครบหรือยัง')
    expect(normalizeQuery('ข้อมูลมาลี')).toBe('มาลีถึงไหนแล้ว')
  })
})

describe('v1.0.3164 ลูกค้าสัมพันธ์', () => {
  it('รถครบ 1 ปี / รับรถแล้วต้องโทร', () => {
    expect(ask('ลูกค้าที่รถครบ 1 ปี')).toMatchObject({ kind: 'anniv' })
    expect(ask('ลูกค้าที่รับรถไปแล้ว 7 วันต้องโทรถามไหม')).toEqual({ kind: 'aftersales' })
    expect(ask('ลูกค้าที่รับรถวันนี้')).toEqual({ kind: 'delivery', day: 'today' })
  })
})

describe('v1.0.3164 เจ้าของร้าน: เทียบลีด / ต้นทุนลีด / เฉลี่ยต่อเดือน', () => {
  it('ลีดเดือนนี้มากกว่าเดือนก่อนไหม = เทียบช่วงเดียวกัน', async () => {
    expect(ask('ลีดเดือนนี้มากกว่าเดือนก่อนไหม')).toEqual({ kind: 'newcust', period: 'month', compare: true })
    expect(ask('ลีดเดือนก่อน')).toMatchObject({ kind: 'newcust', period: 'prevmonth' })
    const { newCustomerAnswer } = await import('./opsQuestions.js')
    const cs = [{ createdAt: '2026-12-02' }, { createdAt: '2026-12-20' }, { createdAt: '2026-11-05' }, { createdAt: '2026-11-28' }]
    const t = newCustomerAnswer(cs, { today: '2026-12-26', compare: true }).text
    expect(t).toContain('เดือนนี้ 2 คน'); expect(t).toContain('ช่วงเดียวกัน 1 คน'); expect(t).toContain('มากกว่า 1 คน'); expect(t).toContain('ทั้งเดือน 2 คน')
  })
  it('ต้นทุนลีด / ยอดเฉลี่ยต่อเดือน', () => {
    expect(ask('ต้นทุนการได้ลูกค้าต่อคน')).toMatchObject({ kind: 'mktspend' })
    expect(normalizeQuery('ยอดขายเฉลี่ยต่อเดือน')).toBe('ปีนี้ขายได้กี่คัน')
  })
})

describe('v1.0.3165 ไฟแนนซ์ + ไตรมาส', () => {
  it('คำถามไฟแนนซ์', () => {
    expect(normalizeQuery('ไฟแนนซ์ที่รอผล')).toBe('ลูกค้าที่รอไฟแนนซ์')
    expect(normalizeQuery('ไฟแนนซ์ที่ค้างนานเกิน 7 วัน')).toBe('รอไฟแนนซ์นานเกิน 7 วัน')
    expect(normalizeQuery('ไฟแนนซ์ไม่ผ่านเดือนนี้')).toBe('ไฟแนนซ์ไม่ผ่านใครบ้าง')
    expect(ask('อัตราอนุมัติไฟแนนซ์')).toEqual({ kind: 'finbank' })
    expect(normalizeQuery('ลูกค้าอาชีพอิสระยื่นไฟแนนซ์ได้ไหม')).toBe('เอกสารไฟแนนซ์อาชีพอิสระ')
    expect(ask('เคสที่ต้องหาคนค้ำ')).toMatchObject({ kind: 'condfin' })
  })
  it('ไตรมาสนี้เป็นยังไง = ยอดไตรมาส', () => {
    expect(normalizeQuery('ไตรมาสนี้เป็นยังไง')).toBe('ยอดไตรมาสนี้')
    expect(normalizeQuery('ปีนี้เป็นไงบ้าง')).toBe('ยอดปีนี้')
  })
  it('v1.0.3166 ใบเสนอเปิดดู/ไม่เปิด · คู่แข่ง', () => {
    expect(normalizeQuery('ใบเสนอราคาที่ลูกค้าเปิดดูแล้ว')).toBe('ใครเปิดใบเสนอบ้าง')
    expect(normalizeQuery('ใบเสนอราคาที่ยังไม่มีคนเปิด')).toBe('ใครยังไม่เปิดใบเสนอ')
    expect(ask('คู่แข่งให้ราคาเท่าไหร่')).toMatchObject({ kind: 'rivalbrands' })
  })
  it('v1.0.3166 ส่งมอบ: รีวิว · ฟิล์ม · ส่งมอบรถX', () => {
    expect(ask('ส่งมอบแล้วยังไม่ได้ขอรีวิว')).toMatchObject({ kind: 'csat' })
    expect(ask('รถติดฟิล์มเสร็จหรือยัง')).toMatchObject({ kind: 'giftprep', item: 'ฟิล์ม' })
    expect(custAsk('ส่งมอบรถมาลีเมื่อไหร่')).toMatchObject({ who: 'มาลี', topic: 'delivery' })
  })
  it('v1.0.3168 คำขอที่รอฉันอนุมัติ · ใครทำ OT เยอะสุด', () => {
    expect(ask('คำขอที่รอฉันอนุมัติ')).toMatchObject({ kind: 'approvals' })
    expect(ask('ใครทำ OT เยอะสุดเดือนนี้')).toMatchObject({ kind: 'otsum' })
  })
  it('v1.0.3169 ลีดไม่รับสาย · ลีดเปลี่ยนเป็นลูกค้า', () => {
    expect(ask('ลีดที่ไม่รับสาย')).toMatchObject({ kind: 'noanswer' })
    expect(ask('ลีดเปลี่ยนเป็นลูกค้าเดือนนี้')).toMatchObject({ kind: 'closerate' })
  })
  it('v1.0.3170 ทดลองขับตามรุ่น · รถทดลองขับเข้าศูนย์', () => {
    expect(ask('ลูกค้าที่ลองขับ SEAL')).toMatchObject({ kind: 'testdrive', day: 'model', model: 'SEAL' })
    expect(ask('ทดลองขับ S07 พรุ่งนี้')).toMatchObject({ kind: 'testdrive', day: 'tomorrow' })
    expect(ask('รถทดลองขับต้องเข้าศูนย์เมื่อไหร่')).toMatchObject({ kind: 'demofleet' })
    const rows = [{ date: '2026-12-20', customerName: 'มาลี', model: 'BYD SEAL', status: 'completed' }, { date: '2026-12-21', customerName: 'สมพร', model: 'ATTO 3', status: 'completed' }]
    const r = testDriveAnswer(rows, { today: '2026-12-26', day: 'model', model: 'SEAL' })
    expect(r.n).toBe(1)
    expect(r.text).toContain('ทดลองขับ SEAL 90 วันล่าสุด — 1 ราย')
  })
  it('v1.0.3175 เตือนพรุ่งนี้ยัง ไม่ใช่ตั้งเตือน', async () => {
    const { parseSelfRemind } = await import('./selfRemind.js')
    expect(parseSelfRemind('เตือนพรุ่งนี้ยัง', '2026-12-26')).toBeNull()
    expect(parseSelfRemind('เตือนวันนี้แล้ว', '2026-12-26')).toBeNull()
    expect(parseSelfRemind('เตือนพรุ่งนี้ส่งเอกสารไฟแนนซ์', '2026-12-26')).toMatchObject({ date: '2026-12-27' })
  })
  it('v1.0.3176 "มาลีโทรแล้วยัง" ไม่ใช่คำสั่ง', async () => {
    const { parseLamiCommand } = await import('./lamiCommands.js')
    const cs = [{ id: 'c1', firstName: 'มาลี', lastName: 'ใจงาม', phone: '0811111111' }]
    for (const q of ['มาลีโทรแล้วยัง', 'จองมาลีแล้วหรือยัง', 'ยื่นไฟแนนซ์มาลีแล้วยังครับ']) expect(parseLamiCommand(q, cs, '2026-12-26'), q).toEqual([])
    expect(parseLamiCommand('มาลีโทรแล้ว', cs, '2026-12-26')[0]).toMatchObject({ kind: 'log' })
  })
  it('v1.0.3177 ถามท้าย เหรอ/เมื่อไหร่/รึเปล่า = คำถามลูกค้า ไม่ใช่การ์ดบันทึก', async () => {
    const { parseLamiCommand } = await import('./lamiCommands.js')
    const cs = [{ id: 'c1', firstName: 'มาลี', lastName: 'ใจงาม', phone: '0811111111' }]
    for (const q of ['มาลีจองแล้วเหรอ', 'มาลีโทรแล้วเมื่อไหร่', 'มาลีไฟแนนซ์ผ่านวันไหน', 'มาลีไม่รับสายรึเปล่า']) expect(parseLamiCommand(q, cs, '2026-12-26'), q).toEqual([])
    expect(custAsk('มาลีจองแล้วเหรอ')).toMatchObject({ who: 'มาลี', topic: 'booked' })
    expect(custAsk('มาลีโทรแล้วเมื่อไหร่')).toMatchObject({ who: 'มาลี', topic: 'last' })
    expect(custAsk('มาลีทดลองขับแล้วรึเปล่า')).toMatchObject({ who: 'มาลี', topic: 'td' })
    expect(custAsk('มาลีไฟแนนซ์ผ่านเมื่อไหร่')).toMatchObject({ who: 'มาลี', topic: 'fin' })
    expect(parseLamiCommand('มาลีไม่รับสาย', cs, '2026-12-26')[0]).toMatchObject({ kind: 'log' })
  })
  it('v1.0.3179 หัวข้อ + ช่วงเวลาแบบสั้น', () => {
    const K = { 'ยอดส่งมอบวันนี้เท่าไหร่': 'delivery', 'ไฟแนนซ์ผ่านเดือนนี้': 'finbank', 'ถอนจองเดือนนี้': 'withdrawn', 'รายได้วันนี้': 'docask', 'ลาเดือนนี้': 'leave', 'โทรวันนี้เท่าไหร่': 'calls', 'นัดวันนี้เท่าไหร่': 'apptday', 'โฆษณาเดือนที่แล้ว': 'mktspend', 'งานซ่อมเดือนนี้เท่าไหร่': 'servicerev' }
    for (const [q, k] of Object.entries(K)) expect(ask(q)?.kind, q).toBe(k)
    expect(normalizeQuery('ค่าคอมวันนี้')).toBe('ค่าคอมเดือนนี้')
  })
  it('v1.0.3180 ลีดปีนี้ = ทั้งปี', async () => {
    const { newCustomerAnswer } = await import('./opsQuestions.js')
    expect(ask('ลีดปีนี้กี่คน')).toMatchObject({ kind: 'newcust', period: 'year' })
    const cs = [{ createdAt: '2026-03-01T03:00:00Z' }, { createdAt: '2026-12-20T03:00:00Z' }, { createdAt: '2025-12-20T03:00:00Z' }]
    const r = newCustomerAnswer(cs, { today: '2026-12-26', period: 'year' })
    expect(r.text).toContain('ปีนี้')
    expect(r.n ?? (r.text.match(/(\d+)\s*คน/) || [])[1] * 1).toBe(2)
  })
  it('v1.0.3181 ใครขายดีกว่า X หรือ Y · Xลาวันนี้ไหม', () => {
    expect(ask('ใครขายดีกว่า สมชาย หรือ วิภา')).toMatchObject({ kind: 'sellervs', a: 'สมชาย', b: 'วิภา' })
    expect(ask('สมชายลาวันนี้ไหม')).toMatchObject({ kind: 'leave', day: 'today' })
  })
  it('v1.0.3182 รถที่ขายดีที่สุด → รุ่นขายดี · รุ่นไหนขายไม่ดี → รถค้างสต็อก', () => {
    expect(ask('รถที่ขายดีที่สุด')).toMatchObject({ kind: 'topmodel', period: '90d' })
    expect(ask('รถที่ขายดีที่สุดเดือนนี้')).toMatchObject({ kind: 'topmodel', period: 'month' })
    expect(ask('ขายดีสุดรุ่นไหน')).toMatchObject({ kind: 'topmodel' })
    expect(normalizeQuery('รุ่นไหนขายไม่ดี')).toBe('รถค้างสต็อก')
  })
  it('v1.0.3183 ร่างข้อความแจ้งรถ/เช็คระยะ/ปลุก + ลูกค้าบอกว่าซื้อที่อื่นแล้ว → ให้ร่างข้อความ', async () => {
    const { isMsgAsk, templateDraft } = await import('./draftTemplates.js')
    for (const q of ['ร่างข้อความแจ้งรถมาถึงแล้ว', 'ร่างข้อความเตือนเช็คระยะ', 'ร่างข้อความปลุกลูกค้าเก่า', 'ลูกค้าบอกว่าไปซื้อที่อื่นแล้ว']) {
      expect(isMsgAsk(q), q).toBe(true)
      expect(templateDraft(q), q).not.toBe('')
    }
    expect(templateDraft('ร่างข้อความเตือนเช็คระยะ', { model: 'SEAL' })).toContain('เช็คระยะ SEAL แล้ว')
    expect(isMsgAsk('ลูกค้าบอกว่าใครขาย')).toBe(false)
  })
  it('v1.0.3185 มาลีถามว่า… / ตอบลูกค้าว่า… / ร่างข้อความ… ไม่ขึ้นการ์ดสั่งงาน', () => {
    const cs = [{ id: 'c1', firstName: 'มาลี', lastName: 'ใจงาม' }]
    for (const q of ['มาลีถามว่าจองแล้ว', 'มาลีถามว่าไม่สนใจแล้ว', 'ลูกค้าอยากรู้ว่ารถมาถึงแล้ว', 'ตอบลูกค้าว่าจองแล้ว', 'ร่างข้อความมาลีรอโปร']) expect(parseLamiCommand(q, cs, '2026-12-26'), q).toEqual([])
    expect(parseLamiCommand('มาลีบอกว่าแพงไป', cs, '2026-12-26')[0]).toMatchObject({ kind: 'note' })
  })
  it('v1.0.3187 มาลีทักมาว่า… = บันทึก LINE · บอกมาลีว่า… ไม่ขึ้นการ์ด', () => {
    const cs = [{ id: 'c1', firstName: 'มาลี', lastName: 'ใจงาม' }]
    expect(parseLamiCommand('มาลีทักมาว่ารถมาถึงแล้ว', cs, '2026-12-26')[0]).toMatchObject({ kind: 'log', type: 'line' })
    expect(parseLamiCommand('มาลีโทรมาว่ารถมาถึงแล้ว', cs, '2026-12-26')[0]).toMatchObject({ kind: 'log', type: 'call' })
    for (const q of ['บอกมาลีว่าจองแล้ว', 'ฉันบอกมาลีว่าไม่สนใจแล้ว', 'แจ้งมาลีว่ารถมาถึงแล้ว']) expect(parseLamiCommand(q, cs, '2026-12-26'), q).toEqual([])
  })
  it('v1.0.3191 ใครลาวันที่ 30 / 2/1 → วันนั้น (เดิมตอบของวันนี้)', async () => {
    expect(ask('ใครลาวันที่ 30')).toMatchObject({ kind: 'leave', day: 'dom', dom: 30 })
    expect(ask('ใครลา 2/1')).toMatchObject({ kind: 'leave', day: 'dom', dom: 2, mon: 1 })
    const { apptDate, leaveAnswer } = await import('./opsQuestions.js')
    expect(apptDate('2026-12-26', { day: 'dom', dom: 30 })).toBe('2026-12-30')
    expect(apptDate('2026-12-26', { day: 'dom', dom: 5 })).toBe('2027-01-05')
    expect(apptDate('2026-12-26', { day: 'dom', dom: 2, mon: 1 })).toBe('2027-01-02')
    const rows = [{ staff: 'สมชาย', status: 'approved', type: 'sick', from: '2026-12-30', to: '2026-12-30' }]
    expect(leaveAnswer(rows, { today: '2026-12-26', day: 'dom', dom: 30 }).text).toContain('สมชาย')
    expect(leaveAnswer(rows, { today: '2026-12-26', day: 'today' }).n).toBe(0)
  })
  it('v1.0.3192 ทดลองขับ/เข้าโชว์รูม วันที่ X → วันนั้น', () => {
    expect(ask('ทดลองขับวันที่ 28')).toMatchObject({ kind: 'testdrive', day: 'dom', dom: 28 })
    expect(ask('นัดเข้าโชว์รูมวันที่ 30')).toMatchObject({ kind: 'showroom', day: 'dom', dom: 30 })
    const rows = [{ customerName: 'มาลี', date: '2026-12-28', status: 'scheduled', time: '10:00' }]
    expect(testDriveAnswer(rows, { today: '2026-12-26', day: 'dom', dom: 28 }).n).toBe(1)
    expect(testDriveAnswer(rows, { today: '2026-12-26', day: 'today' }).n).toBe(0)
  })
  it('v1.0.3193 ส่งมอบวันที่ X → วันนั้น', () => {
    expect(ask('ส่งมอบวันที่ 30')).toMatchObject({ kind: 'delivery', day: 'dom', dom: 30 })
    expect(ask('ส่งมอบ 30/12 มีใคร')).toMatchObject({ kind: 'delivery', day: 'dom', dom: 30, mon: 12 })
    const bks = [{ customerName: 'มาลี', deliveryDate: '2026-12-30', status: 'รอส่งมอบ' }]
    expect(oqDelivery(bks, { today: '2026-12-26', day: 'dom', dom: 30 }).n).toBe(1)
  })
  it('v1.0.3194 ออกรถ X ใช้เงินเท่าไหร่ → ตารางดาวน์/ค่างวด', () => {
    expect(normalizeQuery('ออกรถ ATTO 3 ใช้เงินเท่าไหร่')).toBe('ATTO 3 ผ่อนเดือนละเท่าไหร่')
    expect(normalizeQuery('ซื้อ SEAL ต้องใช้เงินเท่าไหร่')).toBe('SEAL ผ่อนเดือนละเท่าไหร่')
  })
  it('v1.0.3195 นัดเข้าศูนย์วันที่ X', async () => {
    expect(ask('นัดเข้าศูนย์วันที่ 28')).toMatchObject({ kind: 'service', day: 'dom', dom: 28 })
    const { serviceAnswer } = await import('./opsQuestions.js')
    expect(serviceAnswer([{ customerName: 'มาลี', date: '2026-12-28', status: 'scheduled' }], [], { today: '2026-12-26', day: 'dom', dom: 28 }).text).toContain('มาลี')
  })
  it('v1.0.3196 ส่งมอบ 30 ธ.ค. มีใคร → วันนั้น', () => {
    expect(ask('ส่งมอบ 30 ธ.ค. มีใคร')).toMatchObject({ kind: 'delivery', day: 'dom', dom: 30, mon: 12 })
    expect(ask('ทดลองขับ 2 มกราคม มีใคร')).toMatchObject({ kind: 'testdrive', day: 'dom', dom: 2, mon: 1 })
  })
})

describe('v1.0.3198 LAMI ถามสี/รถเทิร์นของลูกค้า ไม่ขึ้นการ์ดบันทึก', () => {
  it('ไม่มีคำสั่ง', async () => {
    const { parseLamiCommand } = await import('./lamiCommands.js')
    const cs = [{ id: 'c1', firstName: 'มาลี', lastName: 'ใจงาม', phone: '0811111111' }]
    for (const q of ['มาลีเลือกสียัง', 'มาลีเทิร์นได้ยัง', 'คุณมาลี อยากได้สียัง']) expect(parseLamiCommand(q, cs, '2026-12-26'), q).toEqual([])
    expect(parseLamiCommand('มาลีเลือกสีขาว', cs, '2026-12-26').length).toBe(1)
  })
})

describe('v1.0.3199 LAMI "มาลีไม่ทดลองขับ" = จดโน้ต ไม่ใช่นัดลองขับ', () => {
  it('note', async () => {
    const { parseLamiCommand } = await import('./lamiCommands.js')
    const cs = [{ id: 'c1', firstName: 'มาลี', lastName: 'ใจงาม', phone: '0811111111' }]
    for (const q of ['มาลีไม่ทดลองขับ', 'มาลียังไม่ได้ทดลองขับ']) expect(parseLamiCommand(q, cs, '2026-12-26').map(x => x.kind), q).toEqual(['note'])
    expect(parseLamiCommand('นัดมาลีทดลองขับพรุ่งนี้ 10 โมง', cs, '2026-12-26')[0].kind).toBe('td')
  })
})

describe('v1.0.3201 LAMI คำเรียก/คำลงท้าย', () => {
  it('อ่านคำสั่งได้', async () => {
    const { parseLamiCommand } = await import('./lamiCommands.js')
    expect(parseLamiCommand('พี่ เบิกค่าน้ำมัน 500', [], '2026-12-26')[0].kind).toBe('claimreq')
  })
})

describe('v1.0.3202 LAMI คำถามที่มีคำเรียก/คำลงท้าย', () => {
  it('อ่านคำถามได้', async () => {
    const { normalizeQuery } = await import('./queryNormalize.js')
    expect(normalizeQuery('พี่ ยอดวันนี้ค้าบ')).toBe('ยอดวันนี้')
    expect(normalizeQuery('รบกวนสรุปยอดเดือนนี้ครับ 🙏')).toBe('สรุปยอดเดือนนี้')
    expect(normalizeQuery('รุ่นไหนขายดีเดือนหน้า')).toContain('หน้า')
  })
})

describe('v1.0.3203 LAMI สถานะ/คำถามลูกค้า', () => {
  it('ไม่ตอบเป็นรายการนัดทั้งร้าน · ถามสี = ถามข้อมูลลูกค้า', async () => {
    const { normalizeQuery } = await import('./queryNormalize.js')
    const { parseOpsSpec } = await import('./opsQuestions.js')
    expect(parseOpsSpec(normalizeQuery('มาลีไม่ทดลองขับ'))).toBeNull()
    expect(parseOpsSpec(normalizeQuery('ลูกค้ายังไม่ทดลองขับ'))).toMatchObject({ kind: 'notd' })
    expect(normalizeQuery('มาลีเลือกสียัง')).toBe('มาลีเลือกสีอะไร')
  })
})

describe('v1.0.3204 นัดตามวันที่', () => {
  it('"นัด วันที่ 30 มีใคร" = นัดของวันนั้น', async () => {
    const { parseOpsSpec, apptDayAnswer } = await import('./opsQuestions.js')
    expect(parseOpsSpec('นัด วันที่ 30 มีใคร')).toMatchObject({ kind: 'apptday', day: 'dom', dom: 30 })
    expect(parseOpsSpec('นัด 30 ธ.ค. มีใคร')).toMatchObject({ kind: 'apptday', day: 'dom', dom: 30, mon: 12 })
    const r = apptDayAnswer([{ date: '2026-12-30', time: '10:00', customerName: 'มาลี', status: 'scheduled' }, { date: '2026-12-26', time: '10:00', customerName: 'วิภา', status: 'scheduled' }], [], { today: '2026-12-26', day: 'dom', dom: 30, mon: 12 })
    expect(r.n).toBe(1)
    expect(r.text).toContain('30/12/2569')
    expect(apptDayAnswer([], [], { today: '2026-12-26', day: 'dom', dom: 30 }).text).toContain('วันที่ 30/12/2569')
  })
})

describe('v1.0.3205 ถาม "มะรืน" ตอบของวันมะรืน', () => {
  it('ทุกหัวข้อ', async () => {
    const { parseOpsSpec } = await import('./opsQuestions.js')
    const t = new Date(Date.now() + 7 * 3600e3 + 2 * 86400e3)
    for (const q of ['ใครลามะรืนมีใคร', 'นัดมะรืนมีใคร', 'ทดลองขับมะรืนมีใคร', 'ส่งมอบมะรืนนี้มีใคร', 'นัดเข้าโชว์รูมมะรืนมีใคร'])
      expect(parseOpsSpec(q), q).toMatchObject({ day: 'dom', dom: t.getUTCDate(), mon: t.getUTCMonth() + 1 })
  })
})

describe('v1.0.3206 รถเข้าศูนย์วันจันทร์', () => {
  it('ตอบของวันจันทร์ที่จะถึง', async () => {
    const { parseOpsSpec } = await import('./opsQuestions.js')
    const now = new Date(Date.now() + 7 * 3600e3), t = new Date(now.getTime() + ((1 - now.getUTCDay() + 7) % 7) * 86400e3)
    expect(parseOpsSpec('รถเข้าศูนย์วันจันทร์มีใคร')).toMatchObject({ kind: 'service', day: 'dom', dom: t.getUTCDate(), mon: t.getUTCMonth() + 1 })
  })
})

describe('v1.0.3207 ใครลาเมื่อวาน / รถเข้าศูนย์เมื่อวาน', () => {
  it('ตอบของเมื่อวาน', async () => {
    const { parseOpsSpec, leaveAnswer, serviceAnswer } = await import('./opsQuestions.js')
    expect(parseOpsSpec('ใครลาเมื่อวาน')).toMatchObject({ kind: 'leave', day: 'yesterday' })
    expect(parseOpsSpec('รถเข้าศูนย์เมื่อวานมีใคร')).toMatchObject({ kind: 'service', day: 'yesterday' })
    const lv = leaveAnswer([{ staff: 'วิภา', from: '2026-12-25', to: '2026-12-25', status: 'approved', type: 'sick' }], { today: '2026-12-26', day: 'yesterday' })
    expect(lv.n).toBe(1); expect(lv.text).toContain('เมื่อวาน')
    const sv = serviceAnswer([{ date: '2026-12-25', time: '09:00', customerName: 'มาลี', status: 'completed' }], [], { today: '2026-12-26', day: 'yesterday' })
    expect(sv.text).toContain('25/12/2569'); expect(sv.text).toContain('มาลี')
  })
})
