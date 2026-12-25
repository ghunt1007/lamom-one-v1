import { describe, it, expect } from 'vitest'
import { parseOpsSpec } from './opsQuestions.js'
import { isCallStatsQuestion, isTeamCallQuestion } from './callStats.js'

describe('v1.0.3118', () => {
  it('ภาษีรถลูกค้า', () => {
    expect(parseOpsSpec('รถคันไหนต้องต่อภาษีเดือนนี้')).toEqual({ kind: 'cartax' })
    expect(parseOpsSpec('ภาษีรถลูกค้าใกล้หมด')).toEqual({ kind: 'cartax' })
  })
  it('อะไหล่ที่รอของ = งานซ่อมรออะไหล่', () => {
    expect(parseOpsSpec('อะไหล่ที่รอของ')).toMatchObject({ kind: 'service', parts: true })
    expect(parseOpsSpec('อะไหล่ไหนใกล้หมด')).toEqual({ kind: 'parts' })
  })
  it('ประชุมเช้าพรุ่งนี้มีเรื่องอะไร', () => {
    expect(parseOpsSpec('ประชุมเช้าพรุ่งนี้มีเรื่องอะไร')?.kind).toBe('cchuddle')
  })
  it('ใครขยัน/ทำงานเยอะสุด = โทรรายคน', () => {
    expect(isCallStatsQuestion('ใครทำงานเยอะสุดสัปดาห์นี้') && isTeamCallQuestion('ใครทำงานเยอะสุดสัปดาห์นี้')).toBe(true)
    expect(isCallStatsQuestion('ใครทำงานวันนี้')).toBe(false)
  })
})

import { custAsk } from './custAsk.js'
describe('v1.0.3118 คำถามรายลูกค้า', () => {
  it('รถมาถึงยัง / ลูกค้าของใคร / เคยได้ใบเสนอไหม', () => {
    expect(custAsk('มาลี รถมาถึงยัง')).toEqual({ who: 'มาลี', topic: 'delivery' })
    expect(custAsk('มาลีเป็นลูกค้าของใคร')?.topic).toBe('seller')
    expect(custAsk('มาลีเคยได้ใบเสนอราคาไหม')?.topic).toBe('quote')
  })
  it('"ปิดได้สัปดาห์หน้า" ไม่ใช่ยอดจอง', () => {
    expect(parseOpsSpec('มาลี สนใจมาก ปิดได้สัปดาห์หน้า')?.kind).not.toBe('bookday')
    expect(parseOpsSpec('ยอดจองสัปดาห์นี้')?.kind).toBe('bookday')
  })
})
