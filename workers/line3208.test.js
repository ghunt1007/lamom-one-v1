import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { LINE_OPS } from './lineOps.js'
describe('v1.0.3208 LINE', () => {
  it('route', () => {
    expect(parseLineCommand('มัดจำรวมเดือนนี้')).toMatchObject({ type: 'ops', kind: 'deposits', spec: { month: 'this' } })
    expect(parseLineCommand('ลูกค้ายกเลิกเพราะอะไรมากสุด')).toMatchObject({ type: 'ops', kind: 'withdrawn', spec: { reasons: true } })
    expect(parseLineCommand('ถอนจองเพราะอะไร')).toMatchObject({ type: 'ops', kind: 'withdrawn' })
    expect(parseLineCommand('ของแต่งขายได้เท่าไหร่เดือนนี้')).toMatchObject({ type: 'ops', kind: 'addonsales', spec: { focus: 'acc' } })
    expect(parseLineCommand('อัตราลูกค้ามาโชว์รูมแล้วจอง')).toMatchObject({ type: 'ops', kind: 'closerate' })
    expect(parseLineCommand('รถมาเดือนหน้ากี่คัน')).toMatchObject({ type: 'ops', kind: 'incoming' })
    expect(parseLineCommand('ป้ายแดงคืนหรือยัง')).toMatchObject({ type: 'plate' })
    expect(parseLineCommand('มาลียกเลิกจอง')).toMatchObject({ type: 'withdrawlink', q: 'มาลี' })
  })
  it('run', () => {
    const d = { bookings: [{ bookingDate: '2026-12-03', status: 'รอรถ', bookingDeposit: 5000, accessoryAmount: 8000, salesName: 'วิภา' }] }
    expect(LINE_OPS.deposits.run(d, { month: 'this' }, '2026-12-26').text).toContain('฿5,000')
    expect(LINE_OPS.addonsales.run(d, { period: 'month', focus: 'acc' }, '2026-12-26').text).toContain('฿8,000')
  })
})
describe('v1.0.3209 LINE', () => {
  it('route', () => {
    expect(parseLineCommand('คาดการณ์ยอดเดือนหน้า')).toEqual({ type: 'dlvfc', next: true })
    expect(parseLineCommand('รถส่งมอบแล้วยังไม่ได้เงินจากไฟแนนซ์')).toMatchObject({ type: 'finpay' })
    expect(parseLineCommand('ทีมมีกี่คน')).toMatchObject({ kind: 'staffcount' })
  })
})
describe('v1.0.3214 LINE', () => {
  it('ลูกค้าที่… = ถามรายการ ไม่ใช่จดโน้ต', () => {
    expect(parseLineCommand('ลูกค้าที่บอกว่าแพง')).toMatchObject({ type: 'ops', kind: 'notesearch' })
    expect(parseLineCommand('ลูกค้าที่ปิดไม่ได้เพราะไฟแนนซ์')).toMatchObject({ type: 'ops', kind: 'lost' })
    expect(parseLineCommand('มาลีบอกว่าแพงไป')).toMatchObject({ type: 'note' })
    expect(parseLineCommand('ลีดจากหน้าร้าน')).toMatchObject({ type: 'ops', kind: 'walkin' })
    expect(parseLineCommand('ลูกค้า hot เดือนนี้').type).not.toBe('none')
  })
})
describe('v1.0.3215 LINE', () => {
  it('ทดลองขับ', () => {
    expect(parseLineCommand('นัดทดลองขับวันเสาร์')).toMatchObject({ type: 'ops', kind: 'testdrive', spec: { day: 'wd', wd: 6 } })
    expect(parseLineCommand('ทดลองขับแล้วจองกี่คน')).toMatchObject({ type: 'ops', kind: 'tdconv' })
    expect(parseLineCommand('นัดทดลองขับมาลีวันเสาร์ 10 โมง')).toMatchObject({ type: 'tdbook', q: 'มาลี' })
    const r = LINE_OPS.tdconv.run({ test_drives: [], bookings: [], customers: [] }, {}, '2026-12-26')
    expect(typeof r.text).toBe('string')
  })
})
