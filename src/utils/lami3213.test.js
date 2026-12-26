import { describe, it, expect } from 'vitest'
import { parseOpsSpec, leaveAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
const ask = q => parseOpsSpec(normalizeQuery(q))
describe('v1.0.3213', () => {
  it('route', () => {
    expect(ask('ใครลาพักร้อนเดือนหน้า')).toMatchObject({ kind: 'leave', day: 'nextmonth' })
    expect(ask('ใครลาเดือนนี้')).toMatchObject({ kind: 'leave', day: 'month' })
    for (const q of ['วันหยุดปีใหม่ร้านปิดวันไหน', 'พรุ่งนี้ร้านเปิดไหม', 'วันหยุดบริษัท', 'ร้านหยุดปีใหม่วันไหน']) expect(normalizeQuery(q), q).toBe('วันหยุดร้าน')
  })
  it('leave next month', () => {
    const rows = [{ status: 'approved', from: '2027-01-05', to: '2027-01-06', staff: 'วิภา', type: 'พักร้อน' }, { status: 'approved', from: '2026-12-27', staff: 'กมล' }]
    const t = leaveAnswer(rows, { today: '2026-12-26', day: 'nextmonth' }).text
    expect(t).toContain('เดือนหน้า'); expect(t).toContain('01/01/2570'); expect(t).toContain('วิภา'); expect(t).not.toContain('กมล')
  })
})
