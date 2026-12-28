import { describe, it, expect } from 'vitest'
import { finBankAnswer, parseOpsSpec } from './opsQuestions.js'
describe('finance approval speed (v1.0.1564)', () => {
  it('adds median submit→approve days and fastest company', () => {
    const mk = (co, sd, ad) => ({ financeCo: co, finStatus: 'ผ่าน', status: 'รอส่งมอบ', bookingDate: '2026-11-01', submitDate: sd, approveDate: ad })
    const bk = [mk('A', '2026-11-02', '2026-11-05'), mk('A', '2026-11-02', '2026-11-06'), mk('A', '2026-11-02', '2026-11-12'), mk('B', '2026-11-02', '2026-11-03'), mk('B', '2026-11-02', '2026-11-04'), mk('B', '2026-11-02', '2026-11-03'), mk('C', '', '')]
    const t = finBankAnswer(bk, { today: '2026-11-28' }).text
    expect(t).toContain('A — ยื่น 3')
    expect(t).toContain('⏱ อนุมัติ ~4 วัน')
    expect(t).toContain('⚡ B อนุมัติเร็วสุด ~1 วัน')
    expect(t).not.toMatch(/C — .*⏱/)
  })
  it('routes speed question', () => {
    expect(parseOpsSpec('ไฟแนนซ์ไหนอนุมัติเร็วสุด')).toEqual({ kind: 'finbank', speed: true })
  })
})
