// (v1.0.2961) จุดเด่น/จุดอ่อน/ความปลอดภัยของรุ่น · ข้อความสำเร็จรูปเพิ่ม · คนค้ำ · ถามวิธีโยนเอกสาร
import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { VEHICLES } from '../src/data/vehicleList.js'
import { parseModelSpec, modelAnswer } from '../src/utils/modelQuestions.js'
import { templateDraft } from '../src/utils/draftTemplates.js'
import { custAsk, custAskLine } from '../src/utils/custAsk.js'
import { salesAlias } from '../src/utils/salesPhrase.js'
import { normalizeQuery } from '../src/utils/queryNormalize.js'
import { howtoAsk } from '../src/utils/saleHowto.js'
import { docHelpText } from '../src/utils/docHelp.js'
import { isMyDayDoneQuestion } from '../src/utils/myDayDone.js'

const ask = q => modelAnswer(parseModelSpec(q, VEHICLES), VEHICLES)

describe('ถามเรื่องรุ่นรถ', () => {
  it('จุดเด่น จุดอ่อน ช่วยขับ ความปลอดภัย ตอบเรื่องนั้นก่อน', () => {
    expect(ask('จุดขาย S07 มีอะไรบ้าง').text).toMatch(/^👉 .*S07\n💪 จุดเด่น/)
    expect(ask('ข้อเสีย S05').text).toMatch(/^👉 .*S05\n⚠️ จุดที่ลูกค้าอาจถาม/)
    expect(ask('S07 มีระบบช่วยขับอะไร').text).toContain('🛣️ ระบบช่วยขับ\n•')
    expect(ask('S05 ปลอดภัยไหม').text).toContain('🛡️ ผลทดสอบการชน: Euro NCAP')
    expect(parseLineCommand('ข้อดีของ S07')).toMatchObject({ type: 'model', q: 'จุดเด่น S07' })
  })
  it('ข้อความที่คัดลอกส่งลูกค้าไม่มีจุดอ่อน', () => {
    for (const q of ['จุดเด่น S07', 'ข้อเสีย S05']) expect(ask(q).copy).not.toMatch(/⚠️|จุดที่ลูกค้าอาจถาม/)
    expect(ask('จุดเด่น S07').copy).toContain('💪 จุดเด่น')
  })
  it('ขอรูปส่งลูกค้า → ข้อมูลรุ่น', () => {
    expect(salesAlias('ขอรูป S07 ส่งลูกค้า')).toBe('S07 สเปค รูป')
    expect(parseLineCommand('ขอราคา S05 ส่งให้ลูกค้า').type).toBe('model')
  })
})

describe('ข้อความสำเร็จรูป', () => {
  it('ตรงเรื่อง ไม่มีตัวเลขราคา', () => {
    for (const [q, has] of [['ร่างข้อความแจ้งวิภาว่ารถมาแล้ว', 'มาถึงโชว์รูมแล้ว'], ['ร่างข้อความขอโทษวิภาที่รถมาช้า', 'ขอโทษ'], ['ข้อความนัดรับรถวิภา', 'นัดวันรับรถ'],
      ['ลูกค้าบอกรอรุ่นใหม่ตอบยังไง', 'รุ่นใหม่'], ['ลูกค้าบอกไม่มีที่ชาร์จตอบยังไง', 'วันละ'], ['ข้อความแจ้งโปรใหม่ให้วิภา', 'โปรโมชันรอบใหม่'], ['ลูกค้าบอกขอเทียบเจ้าอื่นก่อนตอบยังไง', 'เทียบ'], ['ลูกค้าบอกขอดูปีหน้าตอบยังไง', 'เดือนหน้า']]) {
      const t = templateDraft(q, { model: 'S07 (2026)' })
      expect(t, q).toContain(has); expect(t, q).not.toMatch(/฿|\d%|2026/)
    }
    expect(templateDraft('ข้อความขอบคุณลูกค้าที่รับรถ')).toContain('ขอบคุณ')
  })
})

describe('คนค้ำ', () => {
  it('ถามรายคน · ถามรวมไม่ใช่ชื่อ', () => {
    expect(custAsk('วิภาต้องใช้คนค้ำไหม')).toEqual({ who: 'วิภา', topic: 'guar' })
    for (const q of ['ค้าขายต้องมีคนค้ำไหม', 'ออกรถต้องมีคนค้ำไหม', 'ฟรีแลนซ์ต้องใช้คนค้ำไหม', 'ลูกค้าต้องมีคนค้ำไหม', 'พนักงานต้องมีคนค้ำไหม']) expect(custAsk(q), q).toBeNull()
    expect(custAskLine('guar', { c: { occupation: 'ค้าขาย', monthlyIncome: 30000, monthlyDebt: 15000 } })).toMatch(/ธนาคารเป็นคนตัดสิน[\s\S]*รายได้ไม่ประจำ · ผ่อนอย่างอื่นเกิน 40%/)
    expect(custAskLine('guar', { c: { occupation: 'พนักงานบริษัท', monthlyIncome: 50000 } })).toContain('ยื่นไปก่อนได้')
  })
})

describe('เอกสาร', () => {
  it('วิธีโยนและค้นหา', () => {
    expect(howtoAsk('โยนใบเสนอราคาคู่แข่งแล้วได้อะไร')).toBe('doc:ใบเสนอราคาคู่แข่ง')
    expect(howtoAsk('โยนทีละกี่ไฟล์')).toBe('doc:*many')
    expect(howtoAsk('โยนลิงก์กูเกิลชีตได้ไหม')).toBe('doc:*link')
    for (const k of ['*many', '*link']) expect(docHelpText(k)).toMatch(/^[📚🔗]/u)
    expect(normalizeQuery('สลิปไหนรอตรวจ')).toBe('สลิปไหนรอตรวจ')
    expect(parseLineCommand('บัตรประชาชนสมชายหมดอายุเมื่อไหร่')).toMatchObject({ type: 'find', q: 'สมชาย', ask: 'idexp' })
    expect(parseLineCommand('ใบอนุมัติของสมชายอยู่ไหน')).toMatchObject({ type: 'find', q: 'สมชาย', ask: 'docs' })
  })
  it('สรุปงานของฉัน', () => expect(isMyDayDoneQuestion('วันนี้ฉันทำอะไรไปแล้ว')).toBe('today'))
})
