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
