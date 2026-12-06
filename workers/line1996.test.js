import { describe, it, expect } from 'vitest'
import { parseLineCommand, parseTdBooking, buildPlannedFollowupFields } from './daily-report.js'
import { extractThaiTime } from './thaiClock.js'
import { parseNoAnswer } from './noAnswerCmd.js'
describe('v1.0.1996 LINE: time words, no-space names, no-answer', () => {
  it('extractThaiTime', () => {
    expect(extractThaiTime('วิภา พรุ่งนี้ 10 โมง')).toEqual({ time: '10:00', text: 'วิภา พรุ่งนี้' })
    expect(extractThaiTime('x บ่าย 2')?.time).toBe('14:00')
    expect(extractThaiTime('x บ่ายสองโมง')?.time).toBe('14:00')
    expect(extractThaiTime('x 4 โมงเย็น')?.time).toBe('16:00')
    expect(extractThaiTime('x เที่ยงครึ่ง')?.time).toBe('12:30')
    expect(extractThaiTime('x 10.30น.')?.time).toBe('10:30')
    expect(extractThaiTime('วิภา 12.11')).toBeNull() // วันที่ ไม่ใช่เวลา
    expect(extractThaiTime('วิภา พรุ่งนี้')).toBeNull()
  })
  it('plan with time / no space', () => {
    expect(parseLineCommand('นัด วิภา พรุ่งนี้ 10 โมง')).toEqual({ type: 'plan', q: 'วิภา', when: 'พรุ่งนี้', time: '10:00' })
    expect(parseLineCommand('นัดวิภา พรุ่งนี้')).toEqual({ type: 'plan', q: 'วิภา', when: 'พรุ่งนี้' })
    expect(parseLineCommand('นัด วิภา 28/10').type).toBe('plan')
    expect(parseLineCommand('นัดพรุ่งนี้มีใครบ้าง').type).not.toBe('plan')
    expect(parseLineCommand('นัดวันนี้').type).not.toBe('plan')
  })
  it('follow-up keeps time', () => {
    const f = buildPlannedFollowupFields({ id: 'c1', firstName: 'วิภา' }, { dueDate: '2026-12-08', salesperson: 'A', now: '2026-12-07T00:00:00Z', time: '10:00' })
    expect(f.time).toEqual({ stringValue: '10:00' })
    expect(buildPlannedFollowupFields({ id: 'c1' }, { dueDate: '2026-12-08', salesperson: 'A', now: '2026-12-07T00:00:00Z' }).time).toBeUndefined()
  })
  it('test drive spoken time', () => {
    expect(parseTdBooking('นัดทดลองขับ สมชาย พรุ่งนี้ บ่าย 2')).toEqual({ q: 'สมชาย', when: 'พรุ่งนี้', time: '14:00' })
    expect(parseTdBooking('นัดทดลองขับ สมชาย พรุ่งนี้ 14:00')?.time).toBe('14:00')
    expect(parseTdBooking('นัดทดลองขับ สมชาย พรุ่งนี้')?.time).toBe('10:00')
    expect(parseTdBooking('นัดทดลองขับ สมชาย พรุ่งนี้ 25:00')).toBeNull()
  })
  it('find without space', () => {
    expect(parseLineCommand('หาวิภา')).toEqual({ type: 'find', q: 'วิภา' })
    expect(parseLineCommand('หาเบอร์').type).not.toBe('find')
    expect(parseLineCommand('หาลูกค้า').type).not.toBe('find')
  })
  it('no answer', () => {
    expect(parseLineCommand('วิภาไม่รับสาย')).toEqual({ type: 'noanswer', q: 'วิภา' })
    expect(parseNoAnswer('โทรหาวิภาแล้ว ไม่รับสาย')).toEqual({ q: 'วิภา' })
    expect(parseNoAnswer('ไม่รับสาย 0812345678')).toEqual({ q: '0812345678' })
    expect(parseLineCommand('ลูกค้าที่ไม่รับสาย').type).toBe('ops')
    expect(parseNoAnswer('ใครไม่รับสาย')).toBeNull()
  })
})
