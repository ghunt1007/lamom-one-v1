import { describe, it, expect } from 'vitest'
import { parseOpsSpec, topModelAnswer } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('top models + bookday phrasing (v1.0.1940)', () => {
  it('parse', () => {
    for (const q of ['รุ่นไหนขายดี', 'ยอดขายรายรุ่น', 'ยอดจองแต่ละรุ่น', 'รุ่นไหนขายดีสุดเดือนนี้']) expect(parseOpsSpec(q)).toMatchObject({ kind: 'topmodel' })
    expect(parseOpsSpec('รุ่นไหนขายดีสุดเดือนนี้').period).toBe('month')
    expect(parseOpsSpec('รุ่นไหนทดลองขับเยอะสุด')?.kind).not.toBe('topmodel')
    expect(parseOpsSpec('จองวันนี้กี่คัน')).toEqual({ kind: 'bookday', day: 'today' })
    expect(parseLineCommand('รุ่นไหนขายดี')).toMatchObject({ type: 'ops', kind: 'topmodel' })
    expect(parseLineCommand('จองวันนี้กี่คัน')).toMatchObject({ type: 'ops', kind: 'bookday' })
  })
  it('answer', () => {
    const bk = [{ model: 'S07', bookingDate: '2026-12-01' }, { model: 'S07', bookingDate: '2026-11-20' }, { model: 'S05', bookingDate: '2026-12-02' }, { model: 'S05', bookingDate: '2026-12-02', status: 'ถอนจอง' }]
    const r = topModelAnswer(bk, { today: '2026-12-06' })
    expect(r.text).toContain('รวม 3 คัน')
    expect(r.text).toMatch(/🥇 .*S07.*: 2 คัน \(67%\)/)
    expect(topModelAnswer(bk, { today: '2026-12-06', period: 'month' }).n).toBe(2)
  })
})
