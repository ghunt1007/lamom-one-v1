import { describe, it, expect } from 'vitest'
import { templateDraft, isDraftAsk, isMsgAsk } from './draftTemplates.js'
import { salesAlias as R } from './salesPhrase.js'
import { parseCarHereCmd } from './bookingShare.js'

describe('v1.0.2949 ข้อความสำเร็จรูปตอน AI ไม่ว่าง', () => {
  const c = { firstName: 'คุณวิภา', interestedModel: 'DEEPAL S07 (2026)', phone: '0810000000', monthlyIncome: 30000 }
  it('เลือกข้อความตรงเรื่อง', () => {
    const cases = { 'ข้อความขอบคุณหลังจอง วิภา': 'ไว้วางใจจองรถ', 'ข้อความขอบคุณวิภาที่มาโชว์รูม': 'แวะมาดูรถ', 'ข้อความตามสลิปวิภา': 'สลิป', 'ข้อความแจ้งไฟแนนซ์ไม่ผ่านวิภา': 'ยังไม่อนุมัติ', 'ข้อความแจ้งวิภาว่าไฟแนนซ์ผ่าน': 'อนุมัติแล้ว', 'ข้อความชวนวิภามาทดลองขับ': 'ทดลองขับ DEEPAL S07 ตัวจริง', 'วิภาบอกแพงไป ตอบยังไง': 'งบต่อเดือน', 'ลูกค้าบอกรอโปรเดือนหน้า ตอบยังไง': 'เดือนหน้า', 'ข้อความตามวิภา': 'ยังสนใจอยู่ไหม' }
    for (const [q, has] of Object.entries(cases)) { const t = templateDraft(q, { c }); expect(t, q).toContain(has); expect(t, q).toMatch(/^สวัสดีครับคุณวิภา /); expect(t).not.toMatch(/0810000000|30,?000|2026|undefined/) }
  })
  it('เรื่องที่ต้องใช้ข้อมูลจริง ไม่แต่งคำตอบ', () => {
    for (const q of ['ลูกค้ากลัวแบตเสื่อม ตอบยังไง', 'ลูกค้ากลัวศูนย์น้อย ตอบยังไง', 'ลูกค้าถามราคาขายต่อ', 'เขียนประกาศวันหยุด']) expect(templateDraft(q), q).toBe('')
    expect(templateDraft('ข้อความตามลูกค้า')).toMatch(/^สวัสดีครับ /)
  })
  it('ขอข้อความ ไม่ใช่ถามนัด', () => {
    for (const q of ['ข้อความขอบคุณวิภาที่มาโชว์รูม', 'ช่วยเขียนข้อความตามวิภา', 'ข้อความแจ้งวิภาว่าไฟแนนซ์ผ่าน']) expect(isMsgAsk(q), q).toBe(true)
    for (const q of ['ข้อความนัดรับรถวิภา', 'ข้อความอวยพรปีใหม่ลูกค้า', 'ข้อความที่ยังไม่ตอบ']) expect(isMsgAsk(q), q).toBe(false)
  })
  it('รู้ว่าเป็นการขอข้อความ', () => {
    for (const q of ['ข้อความตามวิภา', 'วิภาบอกแพง ตอบยังไง', 'ช่วยเขียนตามวิภา']) expect(isDraftAsk(q), q).toBe(true)
    for (const q of ['ใครต้องโทรตามวันนี้', 'วิภาไฟแนนซ์ผ่านแล้ว']) expect(isDraftAsk(q), q).toBe(false)
  })
})
describe('v1.0.2949 คำพูดสั้น', () => {
  it('แจ้งรถมาแล้ว กลับไปใช้ข้อความนัดรับรถเดิม', () => {
    expect(R('แจ้งวิภาว่ารถมาแล้ว') || '').not.toContain('ร่าง')
    expect(parseCarHereCmd('แจ้งวิภาว่ารถมาแล้ว')).toEqual({ q: 'วิภา' })
    expect(R('ข้อความแจ้งรถมาถึงแล้ววิภา')).toBe('แจ้งวิภาว่ารถมาแล้ว')
  })
  it('รถเทิร์น · โปร', () => {
    expect(R('วิภาไม่ตกลงราคารถเก่า')).toBe('วิภาไม่ตกลงราคาเทิร์น')
    expect(R('วิภาตกลงราคารถเก่าแล้ว')).toBe('วิภาตกลงราคาเทิร์น')
    expect(R('ยกเลิกรถเทิร์นวิภา')).toBe('วิภาไม่เทิร์นแล้ว')
    expect(R('ส่งโปร S07 ให้วิภา')).toBe('โปร S07')
  })
})
