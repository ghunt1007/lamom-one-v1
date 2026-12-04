import { describe, it, expect } from 'vitest'
import { parseAckCommand, sameBookingNo, toFsValue, ackPlan, ackHintLine } from './handoffAck.js'

describe('handoffAck (v1.0.1724)', () => {
  it('parses รับ commands', () => {
    expect(parseAckCommand('รับ BK1000')).toEqual({ bookingNo: 'BK1000' })
    expect(parseAckCommand('✋ รับเรื่องแล้ว BK-1028 ครับ')).toEqual({ bookingNo: 'BK-1028' })
    expect(parseAckCommand('รับเรื่อง SKA0000002')).toEqual({ bookingNo: 'SKA0000002' })
    expect(parseAckCommand('รับป้าย')).toBe(null)
    expect(parseAckCommand('รับรถ BK1000 พรุ่งนี้')).toBe(null)
    expect(parseAckCommand('ลูกค้ารับ BK1000')).toBe(null)
  })
  it('matches booking numbers loosely', () => {
    expect(sameBookingNo('BK-1028', 'bk1028')).toBe(true)
    expect(sameBookingNo('', '')).toBe(false)
  })
  it('encodes nested values', () => {
    expect(toFsValue({ a: 1, b: [true, 'x'], c: null, d: 1.5 })).toEqual({ mapValue: { fields: {
      a: { integerValue: '1' }, b: { arrayValue: { values: [{ booleanValue: true }, { stringValue: 'x' }] } }, c: { nullValue: null }, d: { doubleValue: 1.5 } } } })
  })
  it('plans an ack only when a pending handoff exists', () => {
    const now = '2026-12-05T02:00:00Z'
    expect(ackPlan({ bookingNo: 'BK1' }, 'ก', now).lastHandoff).toBeUndefined()
    expect(ackPlan({ bookingNo: 'BK1', lastHandoff: { dept: 'finance', at: 'x', ackAt: 'y', ackBy: 'ข' } }, 'ก', now).reply).toMatch(/รับเรื่องไปแล้ว โดย ข/)
    const p = ackPlan({ id: 'b1', bookingNo: 'BK1', custName: 'สมชาย ใจดี', lastHandoff: { dept: 'finance', at: 'x', by: 'เอ' }, handoffLog: [{ t: 'send', at: 'x' }] }, 'การเงิน', now)
    expect(p.lastHandoff).toMatchObject({ ackAt: now, ackBy: 'การเงิน', by: 'เอ' })
    expect(p.handoffLog).toHaveLength(2)
    expect(p.handoffLog[1]).toMatchObject({ t: 'ack', dept: 'finance', via: 'line' })
    expect(p.reply).toMatch(/BK1 สมชาย\nแจ้งกลับ เอ แล้ว/)
    expect(p.notice.link).toBe('/crm/bookings?id=b1')
  })
  it('hint line from handoff title', () => {
    expect(ackHintLine('🏦 งานถึงฝ่ายการเงิน/ไฟแนนซ์: BK1000 สมชาย')).toMatch(/^✋ รับเรื่อง: พิมพ์ "รับ BK1000"/)
    expect(ackHintLine('✋ ฝ่ายการเงินรับเรื่องแล้ว: BK1')).toBe('')
  })
  it('ack with a reply note (v1.0.1734)', () => {
    expect(parseAckCommand('รับ BK1000 ขอสลิปเงินเดือนเพิ่ม')).toEqual({ bookingNo: 'BK1000', note: 'ขอสลิปเงินเดือนเพิ่ม' })
    expect(parseAckCommand('รับเรื่อง BK-1028 ครับ: รถเข้าวันศุกร์')).toEqual({ bookingNo: 'BK-1028', note: 'รถเข้าวันศุกร์' })
    expect(parseAckCommand('รับ BK1000 ครับ')).toEqual({ bookingNo: 'BK1000' })
    expect(parseAckCommand('รับ BK1000ครับ')).toEqual({ bookingNo: 'BK1000' })
    const p = ackPlan({ id: 'b1', bookingNo: 'BK1', custName: 'สมชาย', lastHandoff: { dept: 'finance', at: 'x', by: 'เอ' } }, 'การเงิน', 'now', 'ขอสลิป')
    expect(p.lastHandoff.ackNote).toBe('ขอสลิป')
    expect(p.handoffLog[0]).toMatchObject({ t: 'ack', note: 'ขอสลิป' })
    expect(p.notice.body).toMatch(/💬 ขอสลิป/)
    expect(p.reply).toMatch(/💬 ขอสลิป\nแจ้งกลับ เอ แล้ว/)
  })
})

describe('parseUrgentCommand (v1.0.1740)', async () => {
  const { parseUrgentCommand } = await import('./handoffAck.js')
  it('parses', () => {
    expect(parseUrgentCommand('ด่วน BK1000 ลูกค้าขอรับรถวันศุกร์')).toEqual({ bookingNo: 'BK1000', on: true, note: 'ลูกค้าขอรับรถวันศุกร์' })
    expect(parseUrgentCommand('🔥 BK-1028')).toEqual({ bookingNo: 'BK-1028', on: true })
    expect(parseUrgentCommand('ยกเลิกด่วน BK1000')).toEqual({ bookingNo: 'BK1000', on: false })
    expect(parseUrgentCommand('ด่วนมาก')).toBe(null)
    expect(parseUrgentCommand('งานด่วนมีอะไร')).toBe(null)
  })
})

describe('parseBookingMsgCommand (v1.0.1752)', async () => {
  const { parseBookingMsgCommand } = await import('./handoffAck.js')
  it('parses', () => {
    expect(parseBookingMsgCommand('ตอบ BK1000 เอกสารครบแล้ว')).toEqual({ bookingNo: 'BK1000', note: 'เอกสารครบแล้ว' })
    expect(parseBookingMsgCommand('💬 BK-1028: ลูกค้าขอเลื่อน')).toEqual({ bookingNo: 'BK-1028', note: 'ลูกค้าขอเลื่อน' })
    expect(parseBookingMsgCommand('ตอบลูกค้าแล้ว')).toBe(null)
    expect(parseBookingMsgCommand('ตอบ BK1000')).toBe(null)
  })
})

describe('ackHintLine for messages (v1.0.1752)', () => {
  it('hints reply', () => expect(ackHintLine('💬 BK1000 สมชาย: ข้อความจาก เอ')).toBe('💬 ตอบกลับ: พิมพ์ "ตอบ BK1000 ข้อความ"'))
})
