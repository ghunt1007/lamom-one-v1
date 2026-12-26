import { describe, it, expect } from 'vitest'
import { parseOpsSpec, apptDayAnswer, testDriveAnswer, topModelAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { aheadStats, aheadBriefText } from './aheadBrief.js'
import { isSellerRankQuestion } from './monthBrief.js'
import { parseLineCommand } from '../../workers/daily-report.js'
const ask = q => parseOpsSpec(normalizeQuery(q))
const today = '2026-12-26'
describe('v1.0.3217', () => {
  it('route', () => {
    expect(ask('ใครทดลองขับสัปดาห์หน้า')).toMatchObject({ kind: 'testdrive', day: 'nextweek' })
    expect(parseLineCommand('ใครทดลองขับสัปดาห์หน้า')).toMatchObject({ type: 'testdrive', day: 'nextweek' })
    expect(ask('รุ่นไหนขายดีสัปดาห์นี้')).toMatchObject({ kind: 'topmodel', period: 'week' })
    expect(ask('นัดเดือนนี้มีกี่นัด')).toMatchObject({ kind: 'apptday', day: 'restmonth' })
    expect(isSellerRankQuestion('ใครส่งมอบเยอะสุดเดือนนี้')).toBe(true)
  })
  it('answers', () => {
    const dr = [{ customerName: 'สมชาย', date: '2026-12-29', time: '10:00', status: 'scheduled' }, { customerName: 'นี้', date: '2026-12-27', status: 'scheduled' }]
    const t = testDriveAnswer(dr, { today, day: 'nextweek' }).text
    expect(t).toContain('สัปดาห์หน้า (28/12/2569–03/01/2570) — 1 ราย'); expect(t).not.toContain('นี้ ')
    expect(apptDayAnswer([{ custName: 'มาลี', date: '2026-12-31', status: 'scheduled' }], [], { today, day: 'restmonth' }).text).toContain('ที่เหลือเดือนนี้ (26/12/2569–31/12/2569) — 1 นัด')
    expect(topModelAnswer([{ bookingDate: '2026-12-24', model: 'S07' }, { bookingDate: '2026-11-01', model: 'L07' }], { today, period: 'week' }).text).toContain('7 วันล่าสุด (รวม 1 คัน)')
  })
  it('ahead brief counts showroom appointments + test drives', () => {
    const st = aheadStats({ today, mode: 'week', appts: [{ custName: 'มาลี', date: '2026-12-27', status: 'scheduled' }, { custName: 'ยกเลิก', date: '2026-12-27', status: 'cancelled' }], drives: [{ customerName: 'ชาติ', date: '2026-12-28', status: 'scheduled' }] })
    expect(st.appts).toBe(2)
    const tx = aheadBriefText(st)
    expect(tx).toContain('🏬 ลูกค้านัดเข้าร้าน 2 นัด'); expect(tx).toContain('ชาติ (ทดลองขับ)'); expect(tx).not.toContain('ยกเลิก')
    const tm = aheadBriefText(aheadStats({ today, mode: 'tomorrow', appts: [{ custName: 'มาลี', date: '2026-12-27', status: 'confirmed' }] }))
    expect(tm).toContain('🏬 ลูกค้านัดเข้าร้าน/ทดลองขับ 1 นัด — มาลี'); expect(tm).not.toContain('พรุ่งนี้ยังว่าง')
  })
})
