import { describe, it, expect } from 'vitest'
import { namePhraseRewrite, parseTradeInCmd } from './namePhrase.js'
describe('v1.0.2083 namePhraseRewrite', () => {
  it('rewrites', () => {
    expect(namePhraseRewrite('วิภาขอใบเสนอราคา S07')).toBe('ออกใบเสนอ วิภา S07')
    expect(namePhraseRewrite('วิภาขอใบเสนอราคา')).toBe('ออกใบเสนอ วิภา')
    expect(namePhraseRewrite('ใบเสนอราคา วิภา S07')).toBe('ออกใบเสนอ วิภา S07')
    expect(namePhraseRewrite('วิภาขอทดลองขับพรุ่งนี้ 10 โมง')).toBe('นัดทดลองขับ วิภา พรุ่งนี้ 10 โมง')
    expect(namePhraseRewrite('วิภาทดลองขับเสาร์นี้ บ่าย 2')).toBe('นัดทดลองขับ วิภา เสาร์นี้ บ่าย 2')
    expect(namePhraseRewrite('อุมาขอทดลองขับพรุ่งนี้')).toBe('นัดทดลองขับ อุมา พรุ่งนี้')
    expect(namePhraseRewrite('วิภานัดทดลองขับพรุ่งนี้')).toBeNull()
    expect(namePhraseRewrite('วิภาเปลี่ยนเบอร์ 081-234-5678')).toBe('เปลี่ยนเบอร์ วิภา 0812345678')
    expect(namePhraseRewrite('วิภาเบอร์ใหม่ 0812345678')).toBe('เปลี่ยนเบอร์ วิภา 0812345678')
  })
  it('leaves others', () => {
    expect(namePhraseRewrite('วิภาทดลองขับแล้ว สนใจ')).toBeNull()
    expect(namePhraseRewrite('วิภาทดลองขับ')).toBeNull()
    expect(namePhraseRewrite('ใครขอใบเสนอราคาบ้าง')).toBeNull()
    expect(namePhraseRewrite('ลูกค้าขอทดลองขับพรุ่งนี้')).toBeNull()
    expect(namePhraseRewrite('วิภาทดลองขับพรุ่งนี้ได้ไหม')).toBeNull()
  })
})
describe('v1.0.2083 parseTradeInCmd', () => {
  it('parses', () => {
    expect(parseTradeInCmd('วิภามีรถเทิร์น ฮอนด้า ซิตี้ 2018')).toEqual({ q: 'วิภา', car: 'ฮอนด้า ซิตี้', year: 2018, mileage: 0 })
    expect(parseTradeInCmd('วิภาจะเทิร์นรถ Vios ปี 2558 ไมล์ 8 หมื่น')).toEqual({ q: 'วิภา', car: 'Vios', year: 2015, mileage: 80000 })
    expect(parseTradeInCmd('วิภามีรถเก่ามาเทิร์น')).toEqual({ q: 'วิภา', car: '', year: 0, mileage: 0 })
  })
  it('not list questions', () => {
    expect(parseTradeInCmd('ใครมีรถเทิร์น')).toBeNull()
    expect(parseTradeInCmd('รถเทิร์นค้างประเมินกี่คัน')).toBeNull()
    expect(parseTradeInCmd('วิภามีรถเทิร์นไหม')).toBeNull()
  })
})

import { parsePrefCmd, parseInterest } from '../../workers/interestCmd.js'
describe('v1.0.2084 parsePrefCmd', () => {
  it('parses', () => {
    expect(parsePrefCmd('วิภาชอบสีดำ')).toEqual({ q: 'วิภา', color: 'ดำ' })
    expect(parsePrefCmd('วิภางบไม่เกิน 900,000')).toEqual({ q: 'วิภา', budget: 900000 })
    expect(parsePrefCmd('วิภางบ 50')).toBeNull()
    expect(parsePrefCmd('ใครอยากได้สีขาว')).toBeNull()
    expect(parseInterest('วิภาสนใจ AION V สีเทา')).toEqual({ q: 'วิภา', model: 'AION V', color: 'เทา' })
  })
})

import { parseLamiCommand } from './lamiCommands.js'
describe('v1.0.2085 LAMI pref commands', () => {
  const cs = [{ id: 'C1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0800000001' }]
  it('color/budget/occupation are not models', () => {
    expect(parseLamiCommand('วิภาอยากได้สีขาว', cs, '2026-12-12')[0]).toMatchObject({ kind: 'pref', data: { interestedColor: 'ขาว' } })
    expect(parseLamiCommand('วิภางบ 8 แสน', cs, '2026-12-12')[0]).toMatchObject({ kind: 'pref', data: { budget: 800000 } })
    expect(parseLamiCommand('วิภาเป็นเจ้าของกิจการ', cs, '2026-12-12')[0]).toMatchObject({ kind: 'pref', data: { occupation: 'ธุรกิจส่วนตัว/เจ้าของกิจการ' } })
    expect(parseLamiCommand('วิภาสนใจ S07 สีขาว', cs, '2026-12-12')[0]).toMatchObject({ kind: 'model', model: 'S07', color: 'ขาว' })
  })
})

import { custPrefLine } from './customerBrief.js'
describe('v1.0.2086 custPrefLine', () => {
  it('formats', () => {
    expect(custPrefLine({ interestedColor: 'ขาว', budget: 800000, occupation: 'เกษตรกร' })).toBe('🎨 สีขาว · 💰 งบ 800,000 · 💼 เกษตรกร')
    expect(custPrefLine({})).toBe('')
  })
})

import { affordLine } from './payQuestions.js'
describe('v1.0.2087 affordLine', () => {
  it('ok / too high / none', () => {
    expect(affordLine({ price: 800000, rate: 2.5 }, 50000)).toContain('ผ่อนไหว')
    const hi = affordLine({ price: 1200000, rate: 2.5 }, 25000)
    expect(hi).toContain('สูงไป')
    expect(hi).toMatch(/ลองดาวน์|เกินรายได้มาก/)
    expect(affordLine({ price: 800000 }, 0)).toBe('')
  })
})

import { nameFirstVisitNoDay } from './namePhrase.js'
describe('v1.0.2089 more name-first phrasing', () => {
  it('rewrites', () => {
    expect(namePhraseRewrite('มีลูกค้าใหม่ชื่อ สมชาย 0812345678 สนใจ S07')).toBe('ลีดใหม่ สมชาย 0812345678 สนใจ S07')
    expect(namePhraseRewrite('โทรหาวิภา')).toBe('หา วิภา')
    expect(namePhraseRewrite('วิภาขอเวลาคิด 1 สัปดาห์')).toBe('วิภาขอคิดดูก่อน 1 สัปดาห์')
    expect(namePhraseRewrite('วิภาพรุ่งนี้จะพาแฟนมาดูรถ')).toBe('วิภาจะมาดูรถ พรุ่งนี้')
    expect(namePhraseRewrite('วิภาจะพาแฟนมาดูรถ')).toBeNull()
  })
  it('visit without day → note', () => {
    expect(nameFirstVisitNoDay('วิภาจะมาดูรถ')).toBe(true)
    expect(nameFirstVisitNoDay('วิภาจะพาแฟนมาดูรถ')).toBe(true)
    expect(nameFirstVisitNoDay('ใครจะมาดูรถ')).toBe(false)
    expect(nameFirstVisitNoDay('วิภาจะมาดูรถพรุ่งนี้')).toBe(false)
  })
})

import { nameFirstDeliveryStory } from './namePhrase.js'
describe('v1.0.2093 referral / car status / delivery story', () => {
  it('rewrites', () => {
    expect(namePhraseRewrite('วิภาแนะนำเพื่อนมา ชื่อสมชาย 0812345678')).toBe('ลีดใหม่ สมชาย 0812345678 แนะนำโดย วิภา')
    expect(namePhraseRewrite('วิภาแนะนำเพื่อน')).toBeNull()
    expect(namePhraseRewrite('รถวิภามาถึงยัง')).toBe('หา วิภา')
    expect(namePhraseRewrite('วิภาได้รถเมื่อไหร่')).toBe('หา วิภา')
    expect(namePhraseRewrite('ส่งมอบวิภาแล้ว')).toBe('วิภารับรถแล้ว')
  })
  it('delivery story → note', () => {
    expect(nameFirstDeliveryStory('วิภาขอเลื่อนรับรถไปวันที่ 25')).toBe(true)
    expect(nameFirstDeliveryStory('วิภารับรถแล้ว')).toBe(true)
    expect(nameFirstDeliveryStory('ใครรับรถวันนี้')).toBe(false)
  })
})

describe('ส่งไฟแนนซ์แล้ว rewrite (v1.0.2102)', () => {
  it('name in middle → name first', () => {
    expect(namePhraseRewrite('ส่งแบงก์วิภาแล้ว')).toBe('วิภาส่งไฟแนนซ์แล้ว')
    expect(namePhraseRewrite('ยื่นไฟแนนซ์ของวิภาแล้ว')).toBe('วิภาส่งไฟแนนซ์แล้ว')
    expect(namePhraseRewrite('ส่งเอกสารไฟแนนซ์คุณวิภาไปแล้ว')).toBe('วิภาส่งไฟแนนซ์แล้ว')
    expect(namePhraseRewrite('ส่งไฟแนนซ์ไปแล้ว')).toBe(null)
    expect(namePhraseRewrite('ส่งแบงก์วิภายัง')).toBe(null)
  })
})
import { finSubmitFromText } from './finDocList.js'
describe('finSubmitFromText', () => {
  it('detects', () => {
    expect(finSubmitFromText('ส่งไฟแนนซ์แล้ว')).toBe(true)
    expect(finSubmitFromText('ยื่นแบงก์แล้ว')).toBe(true)
    expect(finSubmitFromText('ยังไม่ส่งไฟแนนซ์')).toBe(false)
    expect(finSubmitFromText('จะส่งแบงก์พรุ่งนี้')).toBe(false)
  })
})

import { parseTradeInPrice } from './namePhrase.js'
describe('parseTradeInPrice (v1.0.2111)', () => {
  it('parses', () => {
    expect(parseTradeInPrice('รถเทิร์นวิภา 3 แสน')).toEqual({ q: 'วิภา', offer: 300000 })
    expect(parseTradeInPrice('วิภาเทิร์นได้ 3 แสน')).toEqual({ q: 'วิภา', offer: 300000 })
    expect(parseTradeInPrice('ราคาเทิร์นวิภา 2.8 แสน ค้างไฟแนนซ์ 5 หมื่น')).toEqual({ q: 'วิภา', offer: 280000, loan: 50000 })
    expect(parseTradeInPrice('รถเทิร์นวิภาเท่าไหร่')).toBe(null)
    expect(parseTradeInPrice('รถวิภา 3 แสน')).toBe(null)
  })
})

import { parseTradeInResult } from './namePhrase.js'
describe('parseTradeInResult (v1.0.2115)', () => {
  it('parses', () => {
    expect(parseTradeInResult('วิภาตกลงราคาเทิร์น')).toEqual({ q: 'วิภา', result: 'accepted' })
    expect(parseTradeInResult('เทิร์นวิภาไม่เอา')).toEqual({ q: 'วิภา', result: 'declined' })
    expect(parseTradeInResult('วิภาไม่เทิร์นแล้ว ขายเอง')).toEqual({ q: 'วิภา', result: 'declined' })
    expect(parseTradeInResult('วิภาตกลงแล้ว')).toBe(null)
    expect(parseTradeInResult('วิภาตกลงเทิร์นไหม')).toBe(null)
  })
})
