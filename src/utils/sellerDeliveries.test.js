import { describe, it, expect } from 'vitest'
import { sellerDeliveries, deliveredRows, sellerDeliveriesText } from './sellerDeliveries.js'

const B = [
  { salesName: 'เซลส์ เอ', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2025-03-10' },
  { salesName: 'เซลส์ เอ', status: 'ส่งมอบแล้ว', cutDate: '2025-03-28' },
  { salesName: 'เซลส์ เอ', status: 'ตัดตัวเลขรอส่งมอบ', cutDate: '2026-01-05' },
  { salesName: 'เซลส์ เอ', status: 'ส่งมอบแล้ว' },
  { salesName: 'เซลส์ เอ', status: 'รอรถ', deliveryDate: '2026-02-01' },
  { salesName: 'เซลส์ บี', status: 'ส่งมอบแล้ว', deliveryDate: '2026-11-02' },
  { salesName: 'เซลส์ บี', status: 'ยกเลิก', deliveryDate: '2026-11-02' },
]

describe('sellerDeliveries', () => {
  it('groups delivered cars by seller, year, month and counts missing dates apart', () => {
    const r = sellerDeliveries(B)
    expect(r.total).toBe(5)
    expect(r.noDate).toBe(1)
    expect(r.years).toEqual([2026, 2025])
    const a = r.sellers[0]
    expect(a.name).toBe('เซลส์ เอ')
    expect(a.total).toBe(4)
    expect(a.years[2025].months[2]).toBe(2)
    expect(a.years[2026].total).toBe(1)
    expect(r.sellers[1].years[2026].months[10]).toBe(1)
  })
  it('lists rows for a seller/year/month', () => {
    expect(deliveredRows(B, { seller: 'เซลส์ เอ', year: 2025, month: 2 })).toHaveLength(2)
    expect(deliveredRows(B, { seller: 'เซลส์ เอ', year: 2026 })).toHaveLength(1)
    expect(deliveredRows(B, { seller: 'เซลส์ เอ' })).toHaveLength(4)
  })
  it('writes a Buddhist-era text answer', () => {
    const t = sellerDeliveriesText(B, { seller: 'เซลส์ เอ' })
    expect(t).toContain('ส่งมอบทั้งหมด 4 คัน')
    expect(t).toContain('ปี 2568: 2 คัน (มี.ค. 2)')
    expect(t).toContain('ไม่มีวันที่ส่งมอบ: 1 คัน')
    expect(sellerDeliveriesText(B, { seller: 'เซลส์ เอ', year: 2026 })).toContain('ส่งมอบปี 2569 1 คัน')
    expect(sellerDeliveriesText(B, { seller: 'ไม่มีคนนี้' })).toContain('ไม่พบยอดส่งมอบ')
    expect(sellerDeliveriesText([])).toContain('ยังไม่มีใบจอง')
  })
})

import { sellerDlvSpec } from './sellerDeliveries.js'
import { parseOpsSpec } from './opsQuestions.js'
import { periodSpec } from './monthBrief.js'
describe('sellerDlvSpec', () => {
  it('routes per-seller year/month delivery questions', () => {
    expect(parseOpsSpec('สมชาย ส่งมอบปีไหน เดือนไหน กี่คัน')).toEqual({ kind: 'sellerdlv', year: null })
    expect(parseOpsSpec('เซลส์แต่ละคนส่งมอบปี 2568 กี่คัน')).toEqual({ kind: 'sellerdlv', year: 2025 })
    expect(parseOpsSpec('ยอดส่งมอบของฉันรายเดือน')).toEqual({ kind: 'sellerdlv', year: null })
    expect(periodSpec('สมชายส่งมอบปี 2568 กี่คัน')).toBeNull()
  })
  it('leaves forecast, appointments and shop totals alone', () => {
    expect(sellerDlvSpec('เดือนนี้จะส่งมอบได้กี่คัน')).toBeNull()
    expect(sellerDlvSpec('นัดส่งมอบเดือนไหน')).toBeNull()
    expect(periodSpec('ยอดส่งมอบปี 2568')).toMatchObject({ period: 'year' })
  })
})

import { parseLineCommand } from '../../workers/daily-report.js'
describe('LINE sellerdlv', () => {
  it('answers per-seller delivery questions in LINE', () => {
    for (const q of ['ฉันจะดูแยกรายการว่าเซลล์คนนี้ส่งมอบปีไหน เดือนไหน กี่คัน', 'ส่งมอบรายเซลส์', 'ยอดส่งมอบสมชาย', 'สมชายส่งมอบกี่คัน', 'ยอดส่งมอบแต่ละเซลส์'])
      expect(parseLineCommand(q)).toMatchObject({ type: 'sellerdlv' })
    expect(parseLineCommand('สมชายส่งมอบปี 2568 กี่คัน')).toMatchObject({ type: 'sellerdlv', year: 2025 })
    expect(parseLineCommand('เตรียมส่งมอบรายเซลส์')).toEqual({ type: 'prep', bySeller: true })
    expect(parseLineCommand('วันนี้ส่งมอบกี่คัน').type).not.toBe('sellerdlv')
    expect(parseLineCommand('ส่งมอบเดือนนี้กี่คัน').type).not.toBe('sellerdlv')
  })
})

describe('LINE period questions', () => {
  it('answers year/quarter/month totals', () => {
    expect(parseLineCommand('ปีนี้ส่งมอบไปแล้วกี่คัน')).toEqual({ type: 'period', period: 'year', prev: false })
    expect(parseLineCommand('ยอดไตรมาสนี้')).toMatchObject({ type: 'period', period: 'quarter' })
    expect(parseLineCommand('ปีที่แล้วขายได้กี่คัน')).toMatchObject({ type: 'period', prev: true })
    expect(parseLineCommand('ยอดส่งมอบปี 2568')).toMatchObject({ type: 'period' })
    expect(parseLineCommand('เดือนนี้ส่งมอบกี่คัน')).toEqual({ type: 'mystats' })
    expect(parseLineCommand('สมชายส่งมอบปี 2568 กี่คัน')).toMatchObject({ type: 'sellerdlv' })
  })
})
