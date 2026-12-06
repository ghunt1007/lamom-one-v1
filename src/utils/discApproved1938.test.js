import { describe, it, expect } from 'vitest'
import { parseOpsSpec, discApprovedAnswer } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('ส่วนลดที่อนุมัติแล้ว (v1.0.1938)', () => {
  it('parse', () => {
    for (const q of ['ส่วนลดที่อนุมัติแล้ว', 'ส่วนลดอนุมัติแล้วยังไม่ออกใบเสนอ', 'มีส่วนลดที่ได้อนุมัติแล้วบ้างไหม']) expect(parseOpsSpec(q)).toEqual({ kind: 'discapproved' })
    expect(parseOpsSpec('ส่วนลดรออนุมัติ')).not.toEqual({ kind: 'discapproved' })
    expect(parseLineCommand('ส่วนลดที่อนุมัติแล้ว')).toMatchObject({ type: 'ops', kind: 'discapproved' })
    expect(parseLineCommand('ส่วนลดรออนุมัติ').type).toBe('discpending')
  })
  it('answer', () => {
    const negs = [
      { customer: 'วิภา', model: 'S07', discount: 20000, status: 'approved', sales: 'เอ', date: '2026-12-05' },
      { customer: 'มานี', model: 'S05', discount: 10000, status: 'approved', sales: 'เอ', date: '2026-12-01' },
      { customer: 'ก', status: 'pending', date: '2026-12-05' },
    ]
    const r = discApprovedAnswer(negs, [{ customerName: 'มานี ใจดี', status: 'sent', createdDate: '2026-12-02' }], { today: '2026-12-06' })
    expect(r.text).toContain('ส่วนลดที่อนุมัติแล้ว 30 วันล่าสุด: 2 รายการ')
    expect(r.text).toContain('📄 ยังไม่ออกใบเสนอ 1 ราย:')
    expect(r.text).toContain('• วิภา (S07) ลด ฿20,000')
    expect(r.text).toContain('พิมพ์ ออกใบเสนอ วิภา S07')
    expect(discApprovedAnswer([], [], { today: '2026-12-06' }).n).toBe(0)
  })
})
