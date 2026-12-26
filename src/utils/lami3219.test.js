import { describe, it, expect } from 'vitest'
import { parseOpsSpec, peakAnswer, bookDayAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { monthVsAsk } from './monthVs.js'
import { parseLineCommand } from '../../workers/daily-report.js'
import { LINE_OPS } from '../../workers/lineOps.js'
const ask = q => parseOpsSpec(normalizeQuery(q))
const today = '2026-12-26' // เสาร์
describe('v1.0.3219', () => {
  it('route', () => {
    expect(ask('ยอดจองวันศุกร์')).toEqual({ kind: 'bookday', day: 'wd', wd: 5 })
    expect(ask('วันศุกร์มีใครจองบ้าง')).toEqual({ kind: 'bookday', day: 'wd', wd: 5 })
    expect(ask('วันนี้มีใครจองไหม')).toMatchObject({ kind: 'bookday', day: 'today' })
    expect(ask('วันไหนขายดีสุดในสัปดาห์')).toEqual({ kind: 'peak' })
    expect(ask('ช่วงเวลาไหนลูกค้าเข้าร้านเยอะ')).toEqual({ kind: 'peak' })
    expect(ask('ช่วงไหนโทรหาลูกค้าติดง่าย')).toEqual({ kind: 'calltime' })
    expect(parseLineCommand('วันไหนขายดีสุดในสัปดาห์')).toMatchObject({ type: 'ops', kind: 'peak' })
    expect(parseLineCommand('ช่วงไหนโทรหาลูกค้าติดง่าย')).toMatchObject({ type: 'ops', kind: 'calltime' })
    expect(normalizeQuery('ยอดขายแยกตามเซลส์')).toBe('ใครขายดีสุดเดือนนี้')
    expect(normalizeQuery('ยอดแยกรุ่นเดือนที่แล้ว')).toBe('รถรุ่นไหนขายดีสุดเดือนที่แล้ว')
    expect(monthVsAsk('รถที่ต้องต่อภาษี')).toEqual({ kind: 'cartax' })
    expect(LINE_OPS.calltime && LINE_OPS.peak).toBeTruthy()
  })
  it('answers', () => {
    const b = [{ custName: 'ก', bookingDate: '2026-12-25', status: 'รอรถ' }, { custName: 'ข', bookingDate: '2026-12-18', status: 'รอรถ' }, { custName: 'ค', bookingDate: '2026-12-21', status: 'ถอนจอง' }]
    const d = bookDayAnswer(b, { today, day: 'wd', wd: 5 }).text
    expect(d).toContain('วันศุกร์ที่ผ่านมา (25/12/2569) 1 ใบ'); expect(d).not.toContain('ข')
    const w = [{ visitTime: '2026-12-19T03:30:00.000Z' }, { visitTime: '2026-12-19T04:10:00.000Z' }, { visitTime: '2026-12-12T03:05:00.000Z' }, { visitTime: '2026-12-22T09:00:00.000Z' }]
    const p = peakAnswer({ bookings: b, walkins: w, today }).text
    expect(p).toContain('📝 ใบจอง 2 ใบ'); expect(p).toContain('🚶 walk-in 4 คน'); expect(p).toContain('เสาร์ 3 🔥')
    expect(p).toContain('ชั่วโมงที่เข้าเยอะสุด 10:00–11:00 (2 คน)'); expect(p).toContain('💡 วันเสาร์')
    expect(peakAnswer({ today }).text).toContain('ยังไม่มีใบจองหรือบันทึก walk-in')
  })
})
