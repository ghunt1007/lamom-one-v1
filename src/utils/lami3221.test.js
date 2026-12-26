import { describe, it, expect } from 'vitest'
import { parseOpsSpec, apptIdleAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { custAsk } from './custAsk.js'
import { parseLineCommand } from '../../workers/daily-report.js'
import { LINE_OPS } from '../../workers/lineOps.js'
const ask = q => parseOpsSpec(normalizeQuery(q))
const today = '2026-12-26'
describe('v1.0.3221', () => {
  it('ส่วนลดสูงสุด ไม่ใช่ชื่อลูกค้า', () => {
    expect(custAsk('ส่วนลดสูงสุดเท่าไหร่')).toBeNull()
    expect(parseLineCommand('ส่วนลดสูงสุดเท่าไหร่')).toMatchObject({ type: 'ops', kind: 'discount' })
    expect(custAsk('ส่วนลดมาลีเท่าไหร่')).toEqual({ who: 'มาลี', topic: 'discount' })
  })
  it('เซลส์ที่ยังไม่มีนัด', () => {
    expect(ask('เซลส์คนไหนยังไม่มีนัดสัปดาห์นี้')).toEqual({ kind: 'apptidle', day: 'week' })
    expect(ask('พนักงานขายคนไหนไม่มีนัดพรุ่งนี้')).toEqual({ kind: 'apptidle', day: 'tomorrow' })
    expect(ask('ใครยังไม่มีนัดเลย')).toEqual({ kind: 'nofu' })
    const t = apptIdleAnswer([{ date: '2026-12-28', status: 'scheduled', salesperson: 'วิภา' }], [{ date: '2026-12-27', status: 'scheduled', staff: 'วิภา' }, { date: '2027-01-05', status: 'scheduled', staff: 'กมล' }], { today, day: 'week', staff: ['วิภา', 'กมล', 'วิภา'] }).text
    expect(t).toContain('ยังไม่มีนัดลูกค้า 7 วันนี้ (26/12/2569–01/01/2570) 1 คน'); expect(t).toContain('• กมล'); expect(t).toContain('มีนัดแล้ว: วิภา 2')
    const run = LINE_OPS.apptidle.run({ appointments: [], test_drives: [], customers: [{ assignedTo: 'ต้น', createdAt: '2026-12-01T00:00:00Z' }, { assignedTo: 'อดีต', createdAt: '2025-01-01T00:00:00Z' }] }, { day: 'week' }, today).text
    expect(run).toContain('• ต้น'); expect(run).not.toContain('อดีต')
  })
  it('เหลือกี่วันสิ้นเดือน', () => { expect(normalizeQuery('เหลือกี่วันสิ้นเดือน')).toBe('ยอดเดือนนี้เป็นไง') })
})
