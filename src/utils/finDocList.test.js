import { describe, it, expect } from 'vitest'
import { docsFor, occupationFromText, parseFinDocsQuestion, finDocsStaffText, finDocsCustomerText, docsProgress, LEGACY_DOCS } from './finDocList.js'
import { OCCUPATIONS } from './financeMatch.js'

describe('v1.0.2076 เอกสารยื่นไฟแนนซ์ตามอาชีพ', () => {
  it('every occupation except อื่นๆ has its own list; unknown = old list', () => {
    for (const o of OCCUPATIONS.filter(o => o !== 'อื่นๆ')) expect(docsFor(o).length).toBeGreaterThan(2)
    expect(docsFor('')).toEqual(LEGACY_DOCS)
    expect(docsFor('อื่นๆ')).toEqual(LEGACY_DOCS)
  })
  it('occupation words', () => {
    expect(occupationFromText('เจ้าของกิจการ')).toBe('ธุรกิจส่วนตัว/เจ้าของกิจการ')
    expect(occupationFromText('ลูกค้าค้าขาย')).toBe('ธุรกิจส่วนตัว/เจ้าของกิจการ')
    expect(occupationFromText('ข้าราชการครู')).toBe('ราชการ/รัฐวิสาหกิจ')
    expect(occupationFromText('พนักงานบริษัท')).toBe('พนักงานบริษัทเอกชน')
    expect(occupationFromText('ฟรีแลนซ์')).toBe('ฟรีแลนซ์/อาชีพอิสระ')
    expect(occupationFromText('ทำสวน')).toBe('เกษตรกร')
    expect(occupationFromText('วิภา')).toBe('')
  })
  it('questions', () => {
    expect(parseFinDocsQuestion('เอกสารไฟแนนซ์')).toEqual({ occupation: '' })
    expect(parseFinDocsQuestion('เอกสารไฟแนนซ์ เจ้าของกิจการ')).toEqual({ occupation: 'ธุรกิจส่วนตัว/เจ้าของกิจการ' })
    expect(parseFinDocsQuestion('ยื่นไฟแนนซ์ต้องใช้เอกสารอะไรบ้าง')).toEqual({ occupation: '' })
    expect(parseFinDocsQuestion('ยื่นไฟแนนซ์ต้องใช้อะไรบ้าง')).toEqual({ occupation: '' })
    expect(parseFinDocsQuestion('ข้าราชการต้องใช้เอกสารอะไรบ้าง')).toEqual({ occupation: 'ราชการ/รัฐวิสาหกิจ' })
    expect(parseFinDocsQuestion('ฟรีแลนซ์ออกรถต้องเตรียมเอกสารอะไร')).toEqual({ occupation: 'ฟรีแลนซ์/อาชีพอิสระ' })
    expect(parseFinDocsQuestion('เอกสารไฟแนนซ์ วิภา')).toEqual({ occupation: '', name: 'วิภา' })
    expect(parseFinDocsQuestion('เอกสารไฟแนนซ์ของคุณวิภา')).toEqual({ occupation: '', name: 'วิภา' })
    expect(parseFinDocsQuestion('เอกสารไฟแนนซ์ อะไรบ้าง')).toEqual({ occupation: '' })
    expect(parseFinDocsQuestion('ส่งเอกสารไฟแนนซ์แล้ว')).toBeNull()
    expect(parseFinDocsQuestion('วิภาส่งเอกสารไฟแนนซ์แล้ว')).toBeNull()
    expect(parseFinDocsQuestion('ผ่อน S07 เดือนละเท่าไหร่')).toBeNull()
    expect(parseFinDocsQuestion('ใบจองรอไฟแนนซ์กี่คน')).toBeNull()
  })
  it('texts', () => {
    expect(finDocsStaffText('เกษตรกร')).toContain('☐ ทะเบียนเกษตรกร')
    expect(finDocsStaffText('')).toContain('ทุกอาชีพ')
    const c = finDocsCustomerText('ธุรกิจส่วนตัว/เจ้าของกิจการ', 'นางสาว วิภา ใจดี')
    expect(c).toMatch(/^สวัสดีครับคุณวิภา /)
    expect(c).toContain('Statement บัญชีกิจการ 6 เดือน')
    expect(finDocsCustomerText('', '')).toMatch(/^สวัสดีครับ เอกสาร/)
  })
  it('progress', () => {
    const p = docsProgress(['บัตรประชาชน'], 'เกษตรกร')
    expect(p.have).toEqual(['บัตรประชาชน'])
    expect(p.missing.length).toBe(3)
  })
})

import { parseOccupationCmd, parseIncomeAmount } from './finDocList.js'
describe('v1.0.2078 บันทึกอาชีพ/รายได้ลูกค้า', () => {
  it('amounts', () => {
    expect(parseIncomeAmount('30000')).toBe(30000)
    expect(parseIncomeAmount('25k')).toBe(25000)
    expect(parseIncomeAmount('5 หมื่น')).toBe(50000)
    expect(parseIncomeAmount('1.5 แสน')).toBe(150000)
    expect(parseIncomeAmount('12')).toBe(0)
  })
  it('commands', () => {
    expect(parseOccupationCmd('วิภาเป็นเจ้าของกิจการ')).toEqual({ q: 'วิภา', occupation: 'ธุรกิจส่วนตัว/เจ้าของกิจการ', monthlyIncome: 0 })
    expect(parseOccupationCmd('วิภาทำงานบริษัท เงินเดือน 30000')).toEqual({ q: 'วิภา', occupation: 'พนักงานบริษัทเอกชน', monthlyIncome: 30000 })
    expect(parseOccupationCmd('วิภาอาชีพค้าขาย รายได้ 5 หมื่น')).toEqual({ q: 'วิภา', occupation: 'ธุรกิจส่วนตัว/เจ้าของกิจการ', monthlyIncome: 50000 })
    expect(parseOccupationCmd('วิภาเงินเดือน 25k')).toEqual({ q: 'วิภา', occupation: '', monthlyIncome: 25000 })
    expect(parseOccupationCmd('วิภาเป็นข้าราชการครู')).toEqual({ q: 'วิภา', occupation: 'ราชการ/รัฐวิสาหกิจ', monthlyIncome: 0 })
    expect(parseOccupationCmd('วิภาทำสวน')).toEqual({ q: 'วิภา', occupation: 'เกษตรกร', monthlyIncome: 0 })
    expect(parseOccupationCmd('วิภาเป็นฟรีแลนซ์ รายได้เดือนละ 40,000')).toEqual({ q: 'วิภา', occupation: 'ฟรีแลนซ์/อาชีพอิสระ', monthlyIncome: 40000 })
  })
  it('not commands', () => {
    expect(parseOccupationCmd('วิภาเป็นอะไร')).toBeNull()
    expect(parseOccupationCmd('วิภาเป็นลูกค้า hot')).toBeNull()
    expect(parseOccupationCmd('ใครเป็นเจ้าของกิจการบ้าง')).toBeNull()
    expect(parseOccupationCmd('วิภาทำงานเสร็จแล้ว')).toBeNull()
    expect(parseOccupationCmd('ลูกค้าเป็นเจ้าของกิจการ')).toBeNull()
    expect(parseOccupationCmd('เอกสารไฟแนนซ์ เจ้าของกิจการ')).toBeNull()
  })
})
