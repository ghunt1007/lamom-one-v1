import { describe, it, expect } from 'vitest'
import { parseOpsSpec, apptDayAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
const ask = q => parseOpsSpec(normalizeQuery(q))
const today = '2026-12-26' // เสาร์
describe('v1.0.3216 นัดทั้งสัปดาห์', () => {
  it('route', () => {
    expect(ask('นัดสัปดาห์นี้มีใคร')).toEqual({ kind: 'apptday', day: 'week' })
    expect(ask('นัดลูกค้าอาทิตย์หน้ามีใครบ้าง')).toEqual({ kind: 'apptday', day: 'nextweek' })
    expect(ask('วิภามีนัดสัปดาห์นี้กี่นัด')).toEqual({ kind: 'apptday', day: 'week', who: 'วิภา' })
    expect(ask('ใครมีนัดวันอาทิตย์นี้')).toMatchObject({ kind: 'apptday', day: 'wd', wd: 0 })
    expect(ask('นัดส่งมอบสัปดาห์นี้มีใครบ้าง')).toMatchObject({ kind: 'delivery', day: 'week' })
  })
  it('answer', () => {
    const ap = [{ custName: 'มาลี', date: '2026-12-28', time: '10:00', status: 'scheduled', salesperson: 'วิภา' }, { custName: 'นอกช่วง', date: '2027-01-05', status: 'scheduled' }, { custName: 'ยกเลิก', date: '2026-12-27', status: 'cancelled' }]
    const dr = [{ customerName: 'สมชาย', date: '2026-12-27', time: '13:00', status: 'scheduled', model: 'S07', staff: 'ต้น' }, { customerName: 'ชาติ', date: '2026-12-28', time: '09:00', status: 'scheduled' }]
    const t = apptDayAnswer(ap, dr, { today, day: 'week' }).text
    expect(t).toContain('7 วันนี้ (26/12/2569–01/01/2570) — 3 นัด')
    expect(t.indexOf('สมชาย')).toBeLessThan(t.indexOf('ชาติ')); expect(t.indexOf('ชาติ')).toBeLessThan(t.indexOf('มาลี'))
    expect(t).not.toContain('นอกช่วง'); expect(t).not.toContain('ยกเลิก')
    expect(t).toContain('วันที่นัดเยอะสุด: 28/12/2569 (2 นัด)')
    const n = apptDayAnswer(ap, dr, { today, day: 'nextweek' }).text
    expect(n).toContain('สัปดาห์หน้า (28/12/2569–03/01/2570) — 2 นัด')
    expect(apptDayAnswer([], [], { today, day: 'week' }).text).toContain('ไม่มีนัดลูกค้า')
  })
})
