import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { parseQuoteSpec } from '../src/utils/quoteQuestions.js'

describe('LINE phrasing fixes (v1.0.1941)', () => {
  it('finance wait → finance dept queue', () => {
    expect(parseLineCommand('ใบจองรอไฟแนนซ์')).toMatchObject({ type: 'finwait' })
    expect(parseLineCommand('ใครรอผลไฟแนนซ์')).toMatchObject({ type: 'finwait' })
    expect(parseLineCommand('ใครรอไฟแนนซ์')).toMatchObject({ type: 'finwait' })
    expect(parseLineCommand('ไฟแนนซ์ค้าง')).toMatchObject({ type: 'command' })
  })
  it('hot not called → hot list, never sets temperature', () => {
    expect(parseLineCommand('hot ที่ยังไม่ได้โทร')).toMatchObject({ type: 'ops', kind: 'hotlist' })
    expect(parseLineCommand('ลูกค้า hot ที่ไม่ได้ติดต่อ')).toMatchObject({ type: 'ops', kind: 'hotlist' })
    expect(parseLineCommand('hot สมชาย')).toMatchObject({ type: 'temp', q: 'สมชาย' })
  })
  it('agreed not booked → quotes to book', () => {
    expect(parseLineCommand('ตกลงแล้วยังไม่จอง')).toMatchObject({ type: 'quote', spec: { focus: 'book' } })
    expect(parseLineCommand('ลูกค้าที่ตกลงแล้วยังไม่จอง')).toMatchObject({ type: 'quote' })
    expect(parseQuoteSpec('ใครตกลงแล้วยังไม่ทำใบจอง')).toEqual({ focus: 'book' })
  })
})
