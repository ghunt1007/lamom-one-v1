import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
describe('LINE phrasing (v1.0.1818)', () => {
  it('routes coordination questions', () => {
    expect(parseLineCommand('มีอะไรต้องอนุมัติไหม')).toEqual({ type: 'discpending', all: true })
    expect(parseLineCommand('ขออนุมัติอะไรค้างบ้าง')).toEqual({ type: 'discpending', all: true })
    expect(parseLineCommand('การเงินค้างกี่ใบ')).toEqual({ type: 'command', dept: 'finance' })
    expect(parseLineCommand('สต็อกค้างผูกรถกี่คัน')).toEqual({ type: 'command', dept: 'stock' })
    expect(parseLineCommand('ใบจองไหนยังไม่ได้คีย์ระบบ')).toEqual({ type: 'command', dept: 'admin' })
    expect(parseLineCommand('ใครยังไม่ได้รับเรื่อง')).toEqual({ type: 'ccstat', what: 'ccday' })
    expect(parseLineCommand('ขออนุมัติลา').type).not.toBe('discpending')
  })
})

describe('myleave parse (v1.0.1823)', () => {
  it('routes my-leave questions', () => {
    for (const q of ['ใบลาของฉัน', 'ฉันลาไปกี่วันแล้ว', 'เหลือวันลากี่วัน', 'ใบลาที่ขอไปอนุมัติยัง']) expect(parseLineCommand(q), q).toEqual({ type: 'myleave' })
    expect(parseLineCommand('ใบลารออนุมัติ')).toEqual({ type: 'discpending', all: true })
  })
})
