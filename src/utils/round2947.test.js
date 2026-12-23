import { describe, it, expect } from 'vitest'
import { bankNamed, bankResults, appsOfBank, finConditional, finResultFromText, pickFinApp } from './finDocList.js'
import { parseLineLead } from './leadText.js'
import { salesAlias as R } from './salesPhrase.js'

describe('v1.0.2947 ผลไฟแนนซ์หลายธนาคาร', () => {
  it('แยกผลทีละธนาคาร', () => {
    expect(bankResults('ttb ไม่ผ่าน scb ผ่าน')).toEqual([{ bank: 'ttb', result: 'rejected' }, { bank: 'scb', result: 'approved' }])
    expect(bankResults('กสิกรไม่ผ่าน แต่กรุงศรีอนุมัติแล้ว').map(x => x.result)).toEqual(['rejected', 'approved'])
    for (const q of ['ttb ไม่ผ่าน', 'ttb ผ่าน ttb ไม่ผ่าน', 'ttb ผ่านไหม scb ผ่านไหม', 'ยื่น ttb กับ scb ไปแล้ว', '']) expect(bankResults(q), q).toEqual([])
  })
  it('ชื่อธนาคารไม่ชนคำอื่น', () => {
    expect(bankNamed('ไฟแนนซ์ผ่านแล้ว KBank')).toBe('KBank')
    expect(bankNamed('ผ่านแล้ว ลูกค้าอยู่กรุงเทพ')).toBe('')
    expect(bankNamed('อยากได้ playboy')).toBe('')
  })
  it('ลงผลเฉพาะใบของธนาคารที่พูดถึง', () => {
    const c = { id: 'c1', firstName: 'วิภา' }
    const apps = [{ id: 'a', customerId: 'c1', bank: 'KBank Leasing', status: 'submitted', submittedDate: '2026-12-20' }, { id: 'b', customerId: 'c1', bank: 'ทีทีบีไดรฟ์', status: 'submitted', submittedDate: '2026-12-10' }]
    expect(pickFinApp(appsOfBank(apps, 'ttb'), c).id).toBe('b')
    expect(pickFinApp(appsOfBank(apps, 'กสิกร'), c).id).toBe('a')
    expect(pickFinApp(appsOfBank(apps, 'scb'), c)).toBeNull()
    expect(appsOfBank(apps, '')).toHaveLength(2)
    expect(appsOfBank([{ id: 'x' }], 'scb')).toHaveLength(1)
  })
  it('ผ่านแบบมีเงื่อนไข ยังไม่ใช่อนุมัติ', () => {
    for (const q of ['ไฟแนนซ์อนุมัติแต่ขอดาวน์เพิ่ม 10%', 'อนุมัติแบบมีเงื่อนไข', 'ไฟแนนซ์ผ่านแต่ต้องเพิ่มดาวน์']) { expect(finConditional(q), q).toBe(true); expect(finResultFromText(q), q).toBe('') }
    for (const q of ['ไฟแนนซ์ผ่านแล้ว', 'ไฟแนนซ์ผ่านแล้ว แต่ลูกค้าขอเพิ่มดาวน์']) { expect(finConditional(q), q).toBe(false); expect(finResultFromText(q), q).toBe('approved') }
    expect(finConditional('ไฟแนนซ์ไม่ผ่าน ต้องเพิ่มดาวน์')).toBe(false)
  })
})
describe('v1.0.2947 ประโยคสั้นของเซลส์', () => {
  it('ลีด', () => {
    expect(parseLineLead('ลูกค้าใหม่ walk in สมหมาย 0812223333 สนใจ S05')).toMatchObject({ name: 'สมหมาย', source: 'walk-in' })
    expect(parseLineLead('ลูกค้าใหม่ สมหมาย 0812223333')).toMatchObject({ name: 'สมหมาย' })
    expect(R('084-444-5555 สมใจ สนใจ L07 ดาวน์น้อย')).toBe('ลีดใหม่ สมใจ 0844445555 สนใจ L07 ดาวน์น้อย')
  })
  it('จดและแก้ใบเสนอ', () => {
    expect(R('วิภาเปลี่ยนเป็น 84 งวด')).toBe('แก้ใบเสนอวิภา 84 งวด')
    expect(R('วิภาจ่ายครบแล้ว')).toBe('จด วิภา จ่ายเงินครบแล้ว')
    expect(R('จดเลขรับแจ้งวิภา 12345')).toBe('จด วิภา เลขรับแจ้งประกัน 12345')
    expect(R('วิภามากับครอบครัว สนใจ S07')).toBe('จด วิภา มากับครอบครัว สนใจ S07')
    expect(String(R('รถใหม่ PDI ผ่านแล้ว'))).not.toContain('จด')
  })
})
