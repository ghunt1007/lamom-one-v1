import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { custWorkAsk, custWorkAnswer } from './custWork.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parsePrefCmd } from './namePhrase.js'
import { storyTip } from './storyTips.js'
import { prepForQuestion, prepNamedMiss } from './deliveryPrep.js'
import { custAsk } from './custAsk.js'

const T = '2026-12-24'
describe('v1.0.2932', () => {
  it('ถามเคลม/PDI/งานซ่อมของลูกค้ารายคน', () => {
    expect(custWorkAsk('ใบเคลมมานะถึงไหน')).toEqual({ cust: 'มานะ', topic: 'claim' })
    expect(custWorkAsk('PDI รถมานะผ่านไหม')).toEqual({ cust: 'มานะ', topic: 'pdi' })
    expect(custWorkAsk('รถมานะมีปัญหาอะไรไหม')).toEqual({ cust: 'มานะ', topic: 'all' })
    expect(parseOpsSpec('งานซ่อมสมชายถึงไหน')).toMatchObject({ kind: 'custwork', cust: 'สมชาย', topic: 'repair' })
    for (const q of ['เคลมค้างกี่เรื่อง', 'PDI ค้างกี่คัน', 'เคลมประกันมีอะไรบ้าง', 'รถลูกค้ามีปัญหาอะไรบ้าง', 'งานซ่อมวันนี้มีไหม']) expect(custWorkAsk(q), q).toBeNull()
  })
  it('รวมเฉพาะงานของคนนั้น', () => {
    const d = { customers: [{ id: 'c1', firstName: 'มานะ', lastName: 'ทดสอบ', phone: '0800000001' }, { id: 'c2', firstName: 'มานี', lastName: 'ทดสอบ', phone: '0800000002' }],
      bookings: [{ id: 'b1', customerId: 'c1', vin: 'TESTVIN0001', whitePlate: 'กก 1' }],
      insurance_claims: [{ customer: 'คุณมานะ ทดสอบ', status: 'repairing', insurer: 'ทดสอบประกัน', reported: '2026-12-01' }, { customer: 'มานะ คนอื่น', status: 'reported' }],
      job_cards: [{ plate: 'กก1', status: 'done', createdAt: '2026-12-10' }], complaints: [{ phone: '0800000002', subject: 'ของมานี' }], service_appointments: [], pdi: [{ vin: 'testvin0001', status: 'passed', startDate: '2026-11-01' }] }
    const a = custWorkAnswer({ cust: 'มานะ' }, d, T)
    expect(a.n).toBe(3); expect(a.text).toContain('กำลังซ่อม'); expect(a.text).toContain('PDI · ✅'); expect(a.text).not.toContain('มานี')
    expect(custWorkAnswer({ cust: 'มานะ', topic: 'complaint' }, d, T).n).toBe(0)
    expect(custWorkAnswer({ cust: 'วิชัย' }, d, T).text).toContain('ไม่พบลูกค้า')
  })
  it('เตรียมส่งมอบเจาะชื่อ ไม่ตอบรถทั้งร้าน', () => {
    const bks = [1, 2, 3, 4].map(i => ({ id: 'b' + i, custName: 'มานะ', bookingNo: 'BK-000' + i, status: i < 4 ? 'ส่งมอบแล้ว' : 'รอส่งมอบ' }))
    expect(prepForQuestion(bks, 'ขาดอะไรก่อนส่งมอบ มานะ', { today: T }).n).toBe(1)
    expect(prepForQuestion(bks.map(b => ({ ...b, status: 'รอส่งมอบ' })), 'ขาดอะไรก่อนส่งมอบ มานะ', { today: T }).text).toContain('พิมพ์ชื่อเต็ม')
    expect(prepNamedMiss('ขาดอะไรก่อนส่งมอบ วิชัย').text).toContain('วิชัย'); expect(prepNamedMiss('ขาดอะไรก่อนส่งมอบบ้าง')).toBeNull()
  })
  it('สี + คำแนะนำต่อจากโน้ต', () => {
    expect(parsePrefCmd('มานะเอาสีดำแทน')).toEqual({ q: 'มานะ', color: 'ดำ' })
    expect(storyTip('ขอเลื่อนรับรถเป็นวันศุกร์', { first: 'มานะ' })).toContain('เลื่อนส่งมอบมานะเป็นวันศุกร์')
    expect(storyTip('จะพาแฟนมาดูรถเสาร์นี้', { first: 'มานะ' })).toContain('นัดมานะเสาร์นี้ 10 โมง')
    expect(storyTip('จะมาดูรถ', { first: 'มานะ' })).toContain('พรุ่งนี้')
    expect(storyTip('เพิ่มดาวน์เป็น 3 แสน', { first: 'มานะ' })).toContain('300000')
  })
  it('ประโยคใหม่', () => {
    const m = { 'ลูกค้าที่มาวันนี้มีใครบ้าง': 'ใครมาโชว์รูมวันนี้', 'สรุปคุยกับมานะล่าสุด': 'โน้ตมานะมีอะไรบ้าง', 'มานะเหลืออะไรก่อนรับรถ': 'ขาดอะไรก่อนส่งมอบ มานะ', 'สลิปมานะตรวจหรือยัง': 'มานะโอนครบหรือยัง', 'รถล็อตใหม่เข้าเมื่อไหร่': 'รถที่กำลังมามีรุ่นไหนบ้าง' }
    for (const [q, a] of Object.entries(m)) expect(normalizeQuery(q), q).toBe(a)
    expect(custAsk('ป้ายขาวออกหรือยัง')).toBeNull()
  })
})

describe('v1.0.2932 เบิก/เซ็นสัญญา/ใบจองรายคน', () => {
  it('เบิกโดยไม่พิมพ์ ขอ', async () => {
    const { parseClaimRequest } = await import('./leaveNotice.js'), { parseLamiCommand } = await import('./lamiCommands.js')
    expect(parseClaimRequest('เบิก 500 ค่าทางด่วน')).toMatchObject({ amount: 500, cat: 'transport' })
    expect(parseClaimRequest('เบิกค่าใช้จ่าย 350 ค่าอาหาร')).toMatchObject({ amount: 350, cat: 'meals' })
    for (const q of ['เบิกค่าน้ำมันเดือนนี้เท่าไหร่', 'เบิกป้ายแดงให้มานะ', 'เบิกเงินล่วงหน้า']) expect(parseClaimRequest(q), q).toBeNull()
    expect(parseLamiCommand('เบิก 500 ค่าทางด่วน', [], T)[0]).toMatchObject({ kind: 'claimreq', amount: 500, date: T })
    const cs = [{ id: 'a', firstName: 'มาลี', lastName: 'ทดสอบ' }]
    expect(parseLamiCommand(normalizeQuery('มาลีขอเลื่อนรับรถเป็นวันศุกร์'), cs, T)[0]).toMatchObject({ kind: 'note' })
  })
  it('วันเซ็นสัญญา', async () => {
    const { custAskLine } = await import('./custAsk.js')
    expect(custAsk('มานะเซ็นสัญญาหรือยัง')).toEqual({ who: 'มานะ', topic: 'sign' })
    expect(custAskLine('sign', { c: {}, b: { status: 'รอส่งมอบ', signDate: '2026-12-20' }, today: T })).toContain('เซ็นสัญญาแล้ว 20/12/2569')
    expect(custAskLine('sign', { c: {}, b: { status: 'รอส่งมอบ', signDate: '2026-12-28' }, today: T })).toContain('นัดเซ็นสัญญา')
  })
  it('ใบจองรายคน ไม่ชนคำถามทั้งร้าน', () => {
    expect(normalizeQuery('ใบจองมานะ')).toBe('มานะถึงไหนแล้ว')
    for (const q of ['ใบจองใหม่', 'ใบจองค้าง', 'ใบจองเดือนนี้', 'ใบจองรอไฟแนนซ์']) expect(normalizeQuery(q), q).not.toContain('ถึงไหนแล้ว')
  })
})
