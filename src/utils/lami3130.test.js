// (v1.0.3130) "ลูกค้าที่จองแล้วยังไม่ได้ทำประกัน" = ช่องแจ้งประกัน · "ลูกค้าที่ยังไม่ได้รับเล่ม" = งานทะเบียน
import { describe, it, expect } from 'vitest'
import { bookingYnColumn } from './bookingYn.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('v1.0.3130', () => {
  it('insurance column', () => {
    expect(bookingYnColumn('ลูกค้าที่จองแล้วยังไม่ได้ทำประกัน')?.f).toBe('insuranceNotified')
    expect(bookingYnColumn('ใครยังไม่ได้เลือกประกัน')?.f).toBe('insuranceNotified')
    expect(bookingYnColumn('ใบจองที่ยังไม่ได้ต่อประกัน')).toBeNull()
  })
  it('registration book', () => {
    expect(parseOpsSpec('ลูกค้าที่ยังไม่ได้รับเล่ม')).toEqual({ kind: 'plate' })
    expect(parseOpsSpec('ทะเบียนที่ยังไม่ได้')).toEqual({ kind: 'plate' })
  })
})
