import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'

describe('v1.0.2071 LINE phrasing', () => {
  it('ไม่ได้ติดต่อเกิน N วัน = ลูกค้าเงียบ (ไม่ใช่ลีดใหม่ที่ยังไม่ติดต่อ)', () => {
    expect(parseLineCommand('ลูกค้าที่ไม่ได้ติดต่อเกิน 7 วัน')).toMatchObject({ type: 'ops', kind: 'stale', spec: { min: 7 } })
    expect(parseLineCommand('ลูกค้าที่ยังไม่ได้ติดต่อ')).toMatchObject({ kind: 'newcust', spec: { nofollow: true } })
  })
  it('ต้องขายอีกกี่คัน = เป้าของฉัน', () => {
    for (const q of ['ต้องขายอีกกี่คัน', 'อีกกี่คันถึงเป้า', 'ฉันต้องขายอีกกี่คัน']) expect(parseLineCommand(q).type).toBe('mystats')
  })
  it('รอตัดสินใจ = ใบเสนอรอคำตอบ', () => {
    for (const q of ['ลูกค้าที่รอตัดสินใจ', 'ใครยังไม่ตัดสินใจ']) expect(parseLineCommand(q)).toMatchObject({ type: 'quote', spec: { focus: 'waiting' } })
  })
})

import { isMonthQuestion } from '../src/utils/monthBrief.js'
describe('v1.0.2071 LAMI ต้องขายอีกกี่คัน', () => {
  it('= สรุปเดือนนี้', () => { expect(isMonthQuestion('ต้องขายอีกกี่คัน')).toBe(true); expect(isMonthQuestion('ฉันต้องปิดอีกกี่คัน')).toBe(true) })
})

describe('v1.0.2072 เตือนตัวเองโทรหาลูกค้า = นัดติดตาม', () => {
  it('รูปแบบต่างๆ', () => {
    expect(parseLineCommand('พรุ่งนี้โทรหาวิภา')).toEqual({ type: 'plan', q: 'วิภา', when: 'พรุ่งนี้' })
    expect(parseLineCommand('เตือนฉันโทรวิภาพรุ่งนี้ 10 โมง')).toEqual({ type: 'plan', q: 'วิภา', when: 'พรุ่งนี้', time: '10:00' })
    expect(parseLineCommand('ต้องโทรตามวิภาเสาร์นี้ บ่าย 2')).toEqual({ type: 'plan', q: 'วิภา', when: 'เสาร์นี้', time: '14:00' })
    expect(parseLineCommand('นัดโทรวิภาอีก 3 วัน')).toEqual({ type: 'plan', q: 'วิภา', when: '+3' })
    expect(parseLineCommand('อย่าลืมโทรวิภา')).toEqual({ type: 'plan', q: 'วิภา', when: 'วันนี้' })
  })
  it('คำถาม/ผลโทร/คนในบ้าน ไม่นับ', () => {
    expect(parseLineCommand('พรุ่งนี้ต้องโทรหาใคร').type).toBe('tomorrow')
    expect(parseLineCommand('พรุ่งนี้โทรหาแม่').type).not.toBe('plan')
    expect(parseLineCommand('โทรหาวิภาแล้ว').type).not.toBe('plan')
  })
})

describe('v1.0.2073 เล่าผลไฟแนนซ์', () => {
  it('ไม่ค้นชื่อ "วิภาผ่าน"', () => {
    expect(parseLineCommand('วิภาผ่านไฟแนนซ์แล้ว').type).toBe('none')
    expect(parseLineCommand('วิภาไฟแนนซ์ผ่านยัง')).toEqual({ type: 'find', q: 'วิภา', ask: 'fin' })
  })
})

import { maybePromoQuestion } from '../src/utils/promoQuestions.js'
import { maybeModelQuestion } from '../src/utils/modelQuestions.js'
describe('v1.0.2074 ของแถม/โปรรายรุ่น/สีรถ', () => {
  it('LINE', () => {
    expect(parseLineCommand('ของแถม S07')).toEqual({ type: 'promo', q: 'S07' })
    expect(parseLineCommand('S07 แถมอะไรบ้าง')).toEqual({ type: 'promo', q: 'S07' })
    expect(parseLineCommand('S07 มีโปรไหม')).toEqual({ type: 'promo', q: 'S07' })
    expect(parseLineCommand('ประกันชั้น 1 ฟรีไหม')).toEqual({ type: 'promo', q: '' })
    expect(parseLineCommand('S07 มีสีอะไรบ้าง').type).toBe('model')
    expect(parseLineCommand('วิภามีโปรไหม').type).not.toBe('promo')
  })
  it('LAMI', () => {
    expect(maybePromoQuestion('S07 แถมอะไรบ้าง')).toBe(true)
    expect(maybePromoQuestion('ดาวน์ 0 ได้ไหม')).toBe(true)
    expect(maybeModelQuestion('S07 มีสีอะไรบ้าง')).toBe(true)
  })
})
