import { describe, it, expect } from 'vitest'
import { warningUntil } from './warningLetter.js'
describe('warningUntil (v1.0.3090)', () => {
  it('written warnings last 1 year minus a day; verbal none', () => {
    expect(warningUntil({ level: 'written', date: '2026-03-15' })).toBe('2027-03-14')
    expect(warningUntil({ level: 'final', date: '2024-02-29' })).toBe('2025-02-28')
    expect(warningUntil({ level: 'verbal', date: '2026-03-15' })).toBe('')
    expect(warningUntil({ level: 'written' })).toBe('')
  })
})
import { isWarningAsk, warningsText } from './hrAsk.js'
import { parseOpsSpec } from './opsQuestions.js'
describe('warning questions (v1.0.3092)', () => {
  it('matches phrasing', () => {
    for (const q of ['ใครโดนใบเตือนบ้าง', 'มีใครติดใบเตือนอยู่บ้างครับ', 'ใบเตือนที่ยังมีผล', 'หนังสือเตือนที่ยังไม่หมดอายุมีใครบ้าง']) expect(isWarningAsk(q), q).toBe(true)
    expect(isWarningAsk('ออกใบเตือนวิภา')).toBe(false)
    expect(parseOpsSpec('ใครโดนใบเตือนบ้าง')?.kind).toBe('warnings')
  })
  it('lists live warnings only', () => {
    const t = warningsText([{ staff: 'วิภา', level: 'written', date: '2026-10-27' }, { staff: 'กมล', level: 'final', date: '2025-01-01' }, { staff: 'อนันต์', level: 'verbal', date: '2026-12-01' }], '2026-12-25')
    expect(t).toContain('วิภา — 1 ฉบับ'); expect(t).toContain('26/10/2570'); expect(t).not.toContain('กมล'); expect(t).not.toContain('อนันต์')
    expect(warningsText([], '2026-12-25')).toContain('ไม่มี')
  })
})
import { warningLetterBody } from './hrDocs.js'
describe('warningLetterBody (v1.0.3093)', () => {
  it('escapes and shows until', () => {
    const h = warningLetterBody({ org: { name: 'บริษัท ทดสอบ' }, r: { staff: '<b>วิภา</b>', reason: 'มาสาย', levelLabel: 'ใบเตือนครั้งที่ 1', date: '2026-10-27', until: '2027-10-26' } })
    expect(h).toContain('&lt;b&gt;วิภา'); expect(h).toContain('26 ตุลาคม 2570'); expect(h).toContain('27 ตุลาคม 2569'); expect(h).toContain('119 (4)')
  })
})
