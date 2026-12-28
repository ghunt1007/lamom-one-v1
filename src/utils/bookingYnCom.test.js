import { describe, it, expect } from 'vitest'
import { bookingYnColumn } from './bookingYn.js'
import { parseBookingListSpec, bookingTargets, bookingListIntro } from './bookingQuestions.js'

describe('ค่าคอม Y/N + คอลัมน์ที่ยังไม่ใช้ (v1.0.1562)', () => {
  it('routes commission-paid questions to the ค่าคอม column on delivered bookings', () => {
    expect(bookingYnColumn('คันไหนยังไม่ได้จ่ายค่าคอม')).toMatchObject({ f: 'comPaid', delivered: true })
    expect(bookingYnColumn('ใครยังไม่ได้ค่าคอม')).toMatchObject({ f: 'comPaid' })
    expect(bookingYnColumn('ยังไม่ได้คอมพิวเตอร์')).toBeNull()
  })
  it('says the column is unused when no booking has Y', () => {
    const spec = parseBookingListSpec('คันไหนยังไม่ได้จ่ายค่าคอม')
    const customers = [{ id: 'c1', bookingId: 'b1' }]
    const res = bookingTargets({ customers, bookings: [{ id: 'b1', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-20' }], today: '2026-11-28', spec })
    expect(res.unused).toBe(true)
    expect(bookingListIntro(spec, res)).toContain('ยังไม่มีใบจองไหนกรอกช่อง "ค่าคอม"')
    const res2 = bookingTargets({ customers: [...customers, { id: 'c2', bookingId: 'b2' }], bookings: [{ id: 'b1', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-20' }, { id: 'b2', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-11-20', comPaid: 'Y' }], today: '2026-11-28', spec })
    expect(res2.list.map(x => x.b.id)).toEqual(['b1'])
  })
})

import { bookingYnColumn as ync } from './bookingYn.js'
describe('ค่าคอมก่อน "ยังไม่" (v1.0.1587)', () => {
  it('routes', () => {
    expect(ync('ค่าคอมใครยังไม่จ่าย')?.f).toBe('comPaid')
    expect(ync('ค่าคอมคันไหนยังไม่ได้')?.f).toBe('comPaid')
    expect(ync('คอมพิวเตอร์ยังไม่ได้')).toBeNull()
  })
})
import { parseOpsSpec as pos } from './opsQuestions.js'
describe('routes (v1.0.1587)', () => {
  it('withdrawn + ลูกค้าไหน', () => {
    expect(pos('ใบจองเดือนนี้ถอนกี่ใบ')).toMatchObject({ kind: 'withdrawn', prev: false })
    expect(pos('ใบจองเดือนที่แล้วยกเลิกไปกี่ใบ')).toMatchObject({ kind: 'withdrawn', prev: true })
    expect(parseBookingListSpec('ลูกค้าไหนยังไม่มีไลน์')).not.toBeNull()
  })
})
it('ready but not picked up → booking list, not no-show (v1.0.1588)', () => {
  expect(pos('รถพร้อมส่งแต่ลูกค้ายังไม่มารับ')).toBeNull()
  expect(parseBookingListSpec('รถพร้อมส่งแต่ลูกค้ายังไม่มารับ').statuses).toEqual(['รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'])
  expect(pos('ลูกค้าไม่มาตามนัด')).toMatchObject({ kind: 'noshow' })
})
it('more routes (v1.0.1589)', () => {
  expect(pos('พรุ่งนี้ใครต้องส่งรถ')).toMatchObject({ kind: 'delivery', day: 'tomorrow' })
  expect(pos('พรุ่งนี้ต้องส่งรถเข้าศูนย์ไหม')?.kind).not.toBe('delivery')
  expect(pos('มีรถคันไหนต้องตามประกัน')).toEqual({ kind: 'prep', focus: 'แจ้งประกัน' })
  expect(pos('งานทะเบียนค้างกี่คัน')).toEqual({ kind: 'plate' })
  expect(parseBookingListSpec('ลูกค้ารายไหนยังไม่ได้รับรถ').allOpen).toBe(true)
  expect(bookingYnColumn('ใบจองไหนไม่มีเซลส์')).toMatchObject({ f: 'salesName', missing: true })
  expect(bookingYnColumn('ลูกค้าไม่มีเซลส์')).toBeNull()
})
it('profit per car (v1.0.1590)', () => {
  expect(pos('กำไรต่อคันเฉลี่ย')).toMatchObject({ kind: 'profit', perUnit: true })
  expect(pos('กำไรเดือนนี้เท่าไหร่')?.perUnit).toBeFalsy()
})
import { parseListSpec } from './listQuestions.js'
it('refund + new leads never called (v1.0.1591)', () => {
  expect(pos('ใครยังไม่ได้รับเงินจองคืน')).toMatchObject({ kind: 'refund' })
  expect(parseBookingListSpec('ใครยังไม่ได้รับเงินจองคืน')?.noDeposit).toBeFalsy()
  expect(parseBookingListSpec('ใบจองไหนยังไม่วางมัดจำ').noDeposit).toBe(true)
  expect(parseListSpec('ลีดใหม่ที่ยังไม่ได้โทร')).toMatchObject({ never: true, newToday: false })
})
import { normalizeQuery } from './queryNormalize.js'
it('Thai typo normalisation (v1.0.1598)', () => {
  expect(normalizeQuery('เลขรับเเจ้งได้ยัง')).toBe('เลขรับแจ้งได้ยัง')
  expect(normalizeQuery('ส่งมอบพรุ้งนี้')).toBe('ส่งมอบพรุ่งนี้')
  expect(normalizeQuery('มีรถพร้อมขายไม')).toBe('มีรถพร้อมขายไหม')
  expect(normalizeQuery('ไม่มีใคร')).toBe('ไม่มีใคร')
  expect(pos(normalizeQuery('ส่งมอบพรุ้งนี้'))).toMatchObject({ kind: 'delivery', day: 'tomorrow' })
})
it('more typo normalisation (v1.0.1599)', () => {
  expect(normalizeQuery('ใครรอไฟแนน')).toBe('ใครรอไฟแนนซ์')
  expect(normalizeQuery('ใครรอผลไฟแนนท์')).toBe('ใครรอผลไฟแนนซ์')
  expect(normalizeQuery('ไฟแนนซ์ไหนอนุมัติเยอะสุด')).toBe('ไฟแนนซ์ไหนอนุมัติเยอะสุด')
  expect(normalizeQuery('รถเช็กระยะเดือนนี่')).toBe('รถเช็คระยะเดือนนี้')
  expect(normalizeQuery('ลูกค้าฮอต')).toBe('ลูกค้าhot')
  expect(normalizeQuery('เซลล์คนไหนขายดีสุด')).toBe('เซลส์คนไหนขายดีสุด')
})
it('polite words stripped before instant parsers (v1.0.1600)', () => {
  expect(normalizeQuery('บอกหน่อยใครรอไฟแนนซ์')).toBe('ใครรอไฟแนนซ์')
  expect(normalizeQuery('ช่วยบอกหน่อยว่าใครรอไฟแนนซ์ครับ')).toBe('ใครรอไฟแนนซ์')
  expect(normalizeQuery('สรุปให้หน่อย')).toBe('สรุปให้หน่อย')
  expect(pos(normalizeQuery('ดูนัดวันนี้'))).toMatchObject({ kind: 'apptday', day: 'today' })
  expect(pos('นัดพรุ่งนี้')).toMatchObject({ kind: 'apptday', day: 'tomorrow' })
  expect(pos('นัดคุณสมชายพรุ่งนี้ 10 โมง')).toBeNull()
})
it('film column missing list (v1.0.1601)', () => {
  expect(bookingYnColumn('รถที่ยังไม่ได้ติดฟิล์ม')).toMatchObject({ f: 'film', missing: true })
  expect(bookingYnColumn('ยังไม่ได้ติดตามลูกค้า')).toBeNull()
  const spec = parseBookingListSpec('คันไหนยังไม่ติดฟิล์ม')
  expect(spec?.ynCol?.f).toBe('film')
  expect(bookingTargets({ customers: [{ id: 'c1', bookingId: 'b1' }], bookings: [{ id: 'b1', status: 'รอรถ' }], today: '2026-11-29', spec })).toMatchObject({ unused: true })
  const r = bookingTargets({ customers: [{ id: 'c1', bookingId: 'b1' }, { id: 'c2', bookingId: 'b2' }], bookings: [{ id: 'b1', status: 'รอรถ' }, { id: 'b2', status: 'รอรถ', film: '3M 60%' }], today: '2026-11-29', spec })
  expect(r.list.length).toBe(1)
})
it('นัดรับรถ + weekday = delivery (v1.0.1602)', () => {
  expect(pos('ใครนัดรับรถเสาร์นี้')).toMatchObject({ kind: 'delivery', day: 'wd', wd: 6 })
  expect(pos('ลูกค้ารับรถศุกร์หน้า')).toMatchObject({ kind: 'delivery', day: 'wd', wd: 5, next: true })
  expect(pos('ใครมีนัดเสาร์นี้')).toMatchObject({ kind: 'apptday', wd: 6 })
})
it('ค่าน้ำค่าไฟ + รออะไหล่ (v1.0.1602)', async () => {
  const oq = await import('./opsQuestions.js')
  expect(pos('ค่าน้ำค่าไฟเดือนนี้')).toMatchObject({ kind: 'expense', cat: 'utility' })
  expect(pos('ค่าน้ำมันเดือนนี้')).toMatchObject({ kind: 'expense', cat: 'fuel' })
  expect(oq.moneyMonthAnswer({ opex: [], today: '2026-11-29', kind: 'expense', cat: 'utility' }).text).toContain('ยังไม่ได้บันทึกบิล')
  expect(pos('อะไหล่ที่สั่งยังไม่มา')).toMatchObject({ kind: 'service', parts: true })
  expect(pos('ลูกค้าที่นัดแล้วไม่มา')).toMatchObject({ kind: 'noshow' })
  const r = oq.serviceAnswer([], [{ status: 'waiting_parts', customerName: 'ลูกค้า A', plate: '1กข', createdAt: '2026-11-20' }, { status: 'inprogress', customerName: 'B' }], { today: '2026-11-29', parts: true })
  expect(r.n).toBe(1)
  expect(r.text).toContain('เปิดงานมา 9 วัน')
})
it('booth next / testdrive yesterday / no car yet / arrived today (v1.0.1603)', async () => {
  const oq = await import('./opsQuestions.js')
  expect(pos('งานบูธครั้งหน้าวันไหน')).toMatchObject({ kind: 'boothshift', day: 'next' })
  expect(pos('ออกบูธครั้งไหนได้ลีดเยอะสุด')).toMatchObject({ kind: 'eventbest' })
  const ev = [{ title: 'งาน A', startDate: '2026-11-20' }, { title: 'งาน B', venue: 'เซ็นทรัล', startDate: '2026-12-05', endDate: '2026-12-07', staff: ['กมล'] }, { title: 'งาน C', startDate: '2026-12-20' }]
  const r = oq.boothShiftAnswer(ev, { today: '2026-11-29', day: 'next' })
  expect(r.text).toContain('งาน B')
  expect(r.text).toContain('05/12/2569–07/12/2569')
  expect(r.text).toContain('อีก 6 วัน')
  expect(r.text).toContain('กมล')
  expect(pos('ลูกค้าทดลองขับเมื่อวาน')).toMatchObject({ kind: 'testdrive', day: 'yesterday' })
  const t = oq.testDriveAnswer([{ date: '2026-11-28', time: '10:00', customerName: 'X', status: 'completed' }, { date: '2026-11-29', customerName: 'Y' }], { today: '2026-11-29', day: 'yesterday' })
  expect(t.n).toBe(1)
  expect(t.text).toContain('✅ ขับแล้ว')
  expect(pos('รถมาถึงวันนี้')).toMatchObject({ kind: 'arrived', days: 1 })
  expect(parseBookingListSpec('ลูกค้าคนไหนจองแล้วยังไม่มีรถ')).toBeTruthy()
})
it('stale leads + named waiteta (v1.0.1604)', () => {
  expect(pos('ลีดค้างนานสุด')).toMatchObject({ kind: 'stale' })
  expect(pos('ลีดที่ค้างเกิน 30 วัน')).toMatchObject({ kind: 'stale', min: 30 })
  expect(pos('ลูกค้าที่ยังไม่ปิดการขาย')).toMatchObject({ kind: 'stale' })
  expect(pos('ลีดที่ยังไม่มีคนดูแล')).toMatchObject({ kind: 'unassigned' })
  expect(pos('สมชายได้รถเมื่อไหร่')).toBeNull()
  expect(pos('ใครจะได้รถเมื่อไหร่')).toMatchObject({ kind: 'waiteta' })
})
it('bare prep step word (v1.0.1605)', () => {
  expect(pos('ป้ายแดง')).toMatchObject({ kind: 'prep', focus: 'ทำป้ายแดง' })
  expect(pos('ตัวถัง')).toMatchObject({ kind: 'prep', focus: 'เลขตัวถัง' })
  expect(pos('ยังไม่ได้แจ้งประกัน')).toMatchObject({ kind: 'prep', focus: 'แจ้งประกัน' })
})
it('after-delivery + prep completeness routing (v1.0.1612)', () => {
  expect(pos('งานหลังส่งมอบค้างอะไรบ้าง')).toMatchObject({ kind: 'prep', after: true })
  expect(pos('ลงDMSครบยัง')).toMatchObject({ kind: 'prep', after: true, focus: 'ส่งมอบใน DMS' })
  expect(pos('ประกันแจ้งครบยัง')).toMatchObject({ kind: 'prep', focus: 'แจ้งประกัน' })
  expect(pos('ประกันใกล้หมดมีใคร')).toMatchObject({ kind: 'insurance' })
  expect(pos('รถที่จะส่งมอบอาทิตย์นี้ครบทุกขั้นหรือยัง')).toMatchObject({ kind: 'prep' })
  expect(pos('ส่งมอบพรุ่งนี้มีใคร')).toMatchObject({ kind: 'delivery' })
})
it('revenue / missing cost → P&L (v1.0.1613)', () => {
  expect(pos('ยอดขายเป็นเงินเดือนนี้')).toMatchObject({ kind: 'profit', prev: false })
  expect(pos('รายได้จากการขายรถเดือนก่อน')).toMatchObject({ kind: 'profit', prev: true })
  expect(pos('ต้นทุนรถคันไหนยังไม่กรอก')).toMatchObject({ kind: 'profit' })
  expect(pos('รายได้ของฉันเดือนนี้')).toBeNull()
})
it('after-sales calls + waiting pickup (v1.0.1614)', () => {
  expect(pos('ใครยังไม่ได้ทำแบบประเมิน')).toMatchObject({ kind: 'aftersales' })
  expect(pos('ใครยังไม่ได้ดูแลหลังส่งมอบ')).toMatchObject({ kind: 'aftersales' })
  expect(pos('งานหลังส่งมอบค้างอะไรบ้าง')).toMatchObject({ kind: 'prep', after: true })
  expect(parseBookingListSpec('ใครรอรับรถ')?.statuses).toEqual(['รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'])
})
it('Thai digits (v1.0.1615)', () => {
  expect(normalizeQuery('ลีดที่ค้างเกิน ๓๐ วัน')).toBe('ลีดที่ค้างเกิน 30 วัน')
  expect(pos(normalizeQuery('ลีดที่ค้างเกิน ๓๐ วัน'))).toMatchObject({ kind: 'stale', min: 30 })
  expect(pos(normalizeQuery('ส่งมอบ ๗ วันข้างหน้า'))).toMatchObject({ kind: 'delivery', day: 'week' })
})
it('"of mine" questions (v1.0.1619)', () => {
  expect(parseBookingListSpec('ใบจองของฉัน')).toBeTruthy()
  expect(parseBookingListSpec('ใบจองของวิภา')?.sellerQ || parseBookingListSpec('ใบจองของวิภา')).toBeTruthy()
  expect(pos('ลีดของฉัน')).toMatchObject({ kind: 'mycust' })
  expect(pos('ฉันมีนัดอะไรบ้าง')).toMatchObject({ kind: 'apptday', day: 'today' })
  expect(pos('รถที่ฉันต้องส่งมอบ')).toMatchObject({ kind: 'delivery', day: 'week' })
})
