// (v1.0.3124) ใบจองรอเลขตัวถัง · รถมาแล้วลูกค้ายังไม่มารับ · ใบจองเดือนนี้ที่ยกเลิก · อนุมัติส่วนลด X
import { describe, it, expect } from 'vitest'
import { parseOpsSpec } from './opsQuestions.js'
import { parseBookingListSpec } from './bookingQuestions.js'

describe('v1.0.3124 phrasing', () => {
  it('booking lists', () => {
    expect(parseBookingListSpec('ใบจองที่รอเลขตัวถัง')?.noVin).toBe(true)
    expect(parseBookingListSpec('รถมาแล้วแต่ลูกค้ายังไม่มารับ')?.statuses).toEqual(['รอส่งมอบ', 'ตัดตัวเลขรอส่งมอบ'])
  })
  it('ops', () => {
    expect(parseOpsSpec('ใบจองเดือนนี้ที่ยกเลิก')).toEqual({ kind: 'withdrawn', prev: false })
    expect(parseOpsSpec('อนุมัติส่วนลดมาลี')).toEqual({ kind: 'approvals', only: 'discount' })
  })
})
