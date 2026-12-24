// (v1.0.2963) จ่ายด้วยเช็ค / รูดบัตร · คำเรียกเอกสาร
import { describe, it, expect } from 'vitest'
import { parseDocReply, slipLine, slipKey, slipBookingPlan, catFromWords } from './docReader.js'
import { slipPayeeWarn, payMethod, waitingSlips } from './paySlips.js'

import { salesAlias, leadTimeAsk } from './salesPhrase.js'
import { faqUnanswered } from './shopFaq.js'
import { findModels } from './modelQuestions.js'
import { custBudgetSpec, parseOpsSpec } from './opsQuestions.js'
import { isQuoteUnseenQuestion, unseenQuotesText } from './quoteShare.js'
import { VEHICLES } from '../data/vehicleList.js'

const read = slip => parseDocReply(JSON.stringify({ category: 'payment_slip', title: 'x', summary: 'x', customer: { name: 'สมศรี ทดสอบ' }, slip })).slip
describe('เช็คและรูดบัตร', () => {
  it('อ่านวิธีจ่าย และเตือนก่อนยืนยันยอด', () => {
    const q = read({ amount: '200,000', paidAt: '2026-12-28', bank: 'กสิกรไทย', toName: 'บริษัท ทดสอบ จำกัด', ref: '00123456', method: 'cheque' })
    expect(q).toMatchObject({ method: 'cheque', amount: 200000, ref: '3456' })
    expect(slipLine(q)).toMatch(/^🧾 เช็ค 200,000 บาท/)
    expect(slipPayeeWarn(q)).toContain('ลงวันที่ 28/12/2569')
    expect(slipKey(q)).toBeTruthy()
    expect(slipKey({ ...q, ref: '9999' })).not.toBe(slipKey(q))
    expect(slipPayeeWarn(read({ amount: 5000, method: 'สลิปรูดบัตร' }))).toContain('เครื่องรูดบัตร')
    expect(payMethod('แคชเชียร์เช็ค')).toBe('cashier')
    const t = read({ amount: 5000, paidAt: '2026-12-24T10:00', method: 'transfer', toName: 'บริษัท ทดสอบ จำกัด' })
    expect(t.method).toBeUndefined()
    expect(slipLine(t)).toMatch(/^💸 สลิปโอน/)
    expect(slipPayeeWarn(t)).toBe('')
  })
  it('ใบจองจำวิธีจ่ายให้การเงินเห็น', () => {
    const c = { id: 'c1', firstName: 'สมศรี', lastName: 'ทดสอบ', phone: '0812345678' }
    const b = { id: 'b1', customerId: 'c1', custName: 'สมศรี ทดสอบ', phone: '0812345678', status: 'จองแล้ว', bookingDeposit: 5000 }
    const p = slipBookingPlan(read({ amount: 5000, method: 'cheque', paidAt: '2026-12-28', ref: '123456' }), c, [b], { today: '2026-12-24' })
    expect(waitingSlips({ ...b, ...p.data })[0].method).toBe('cheque')
    expect(p.match).toContain('เคลียร์เงิน')
  })
  it('คำเรียกเอกสาร', () => {
    for (const [w, k] of [['หนังสือมอบอำนาจ', 'customer_doc'], ['แคชเชียร์เช็ค', 'payment_slip'], ['สลิปรูดบัตร', 'payment_slip'], ['ภพ20', 'customer_doc'], ['สมุดรับประกัน', 'gear_doc'], ['ใบขอเปลี่ยนแปลงการจอง', 'booking_change'], ['สลิปโอนเงิน', 'payment_slip']]) expect(catFromWords(w), w).toBe(k)
  })
})

describe('คำถามเงื่อนไขร้าน', () => {
  it('ถามหลายแบบ → ข้อเดียวกัน ไม่เดาแทนร้าน', () => {
    for (const [q, a] of [['ลูกค้ารูดบัตรจองได้ไหม', 'จ่ายด้วยบัตรเครดิตได้ไหม'], ['ลูกค้าจ่ายเช็คได้ไหม', 'จ่ายด้วยเช็คได้ไหม'], ['อายุ 65 ผ่อนได้ไหม', 'อายุเท่าไหร่ถึงผ่อนได้'], ['เพิ่งทำงาน 3 เดือนกู้ได้ไหม', 'ต้องทำงานกี่เดือนถึงกู้ได้'],
      ['ผ่อนไปแล้วขายต่อได้ไหม', 'ผ่อนไม่หมดขายต่อได้ไหม'], ['น้ำท่วมขับ S07 ได้ไหม', 'ขับลุยน้ำท่วมได้ไหม'], ['เช็คระยะครั้งแรกกี่กิโล', 'เช็กระยะครั้งแรกเมื่อไหร่'], ['อะไหล่รอนานไหม', 'อะไหล่แพงหรือรอนานไหม']]) {
      expect(salesAlias(q), q).toBe(a); expect(faqUnanswered(a), a).toBe(a)
    }
    expect(leadTimeAsk('อะไหล่แพงหรือรอนานไหม')).toBeNull()
    expect(salesAlias('ลูกค้าเป็นฟรีแลนซ์ยื่นยังไง')).toBe('เอกสาร ฟรีแลนซ์')
  })
  it('งบเป็นช่วง · ติ๊กต่อก · คิวโทร · ใบเสนอที่ยังไม่เปิด', () => {
    expect(custBudgetSpec('ใครงบ 8 แสนถึงล้าน')).toMatchObject({ min: 800000, max: 1000000 })
    expect(custBudgetSpec('ลูกค้างบ 9 แสน - 1.2 ล้าน')).toMatchObject({ min: 900000, max: 1200000 })
    expect(custBudgetSpec('ลูกค้างบ 7-9 แสน')).toMatchObject({ min: 700000, max: 900000 })
    expect(parseOpsSpec('ลีดจากติ๊กต่อกวันนี้')).toMatchObject({ source: 'tiktok', period: 'today' })
    expect(salesAlias('ช่วยจัดคิวโทรให้หน่อย')).toBe('วันนี้ควรโทรหาใคร')
    expect(salesAlias('ส่งข้อความหาลูกค้าที่รอโปร')).toBe('ใครรอโปร')
    expect(isQuoteUnseenQuestion('ใครยังไม่เปิดใบเสนอ')).toBe(true)
    const now = Date.parse('2026-12-24T05:00:00Z'), mk = o => ({ customerName: 'มานะ', vehicleLabel: 'S07', status: 'sent', shareAt: '2026-12-22T03:00:00Z', ...o })
    const t = unseenQuotesText([mk({}), mk({ customerName: 'เปิดแล้ว', shareViews: 2 }), mk({ customerName: 'จองแล้ว', bookingId: 'b' }), mk({ customerName: 'ส่งรูป', shareAt: '' })], now)
    expect(t).toMatch(/1 ราย/); expect(t).toMatch(/มานะ \(S07\) · ส่งลิงก์ 2 วันแล้ว/); expect(t).not.toMatch(/จองแล้ว|ส่งรูป/)
  })
  it('Seal U ไม่ใช่ Seal', () => {
    expect(findModels('S07 กับ BYD Seal U ต่างกันยังไง', VEHICLES).some(m => /seal/i.test(m))).toBe(false)
    expect(findModels('S07 กับ BYD Seal ต่างกันยังไง', VEHICLES).some(m => /seal/i.test(m))).toBe(true)
  })
})
