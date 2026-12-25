// (v1.0.3134) นัดของฉันวันนี้ · นัดที่ยกเลิกวันนี้ · นัดที่ยังไม่ยืนยัน · ใครมีนัดเยอะสุด
import { describe, it, expect } from 'vitest'
import { parseOpsSpec, apptUnconfAnswer } from './opsQuestions.js'

describe('v1.0.3134', () => {
  it('parses', () => {
    expect(parseOpsSpec('นัดของฉันวันนี้')).toEqual({ kind: 'apptday', day: 'today' })
    expect(parseOpsSpec('นัดของวิภาพรุ่งนี้')).toMatchObject({ kind: 'apptday', day: 'tomorrow', who: 'วิภา' })
    expect(parseOpsSpec('นัดมาลีพรุ่งนี้')).toBeNull() // คำสั่งนัด
    expect(parseOpsSpec('นัดที่ยกเลิกวันนี้')).toEqual({ kind: 'noshow', cancelled: true, range: 1 })
    expect(parseOpsSpec('นัดที่ลูกค้ายังไม่ยืนยัน')).toEqual({ kind: 'apptunconf' })
    expect(parseOpsSpec('ใครมีนัดเยอะสุด')).toEqual({ kind: 'apptunconf', top: true })
  })
  it('answers', () => {
    const appts = [
      { custName: 'ก', date: '2026-12-26', time: '10:00', status: 'scheduled', salesperson: 'วิภา' },
      { custName: 'ข', date: '2026-12-27', status: 'confirmed', salesperson: 'วิภา' },
      { custName: 'ค', date: '2026-12-28', status: 'scheduled', custConfirmedAt: 'x', salesperson: 'กมล' },
      { custName: 'ง', date: '2027-01-20', status: 'scheduled', salesperson: 'กมล' },
    ]
    const r = apptUnconfAnswer(appts, [{ customerName: 'จ', date: '2026-12-25', status: 'scheduled', staff: 'กมล', model: 'S07' }], { today: '2026-12-25' })
    expect(r.n).toBe(2)
    expect(r.text).toContain('2/4 นัด')
    expect(r.text).toContain('• ก')
    expect(r.text).not.toContain('• ข')
    const t = apptUnconfAnswer(appts, [], { today: '2026-12-25', top: true })
    expect(t.text).toContain('1. วิภา — 2 นัด')
  })
})
