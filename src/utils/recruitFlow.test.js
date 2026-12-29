import { expect, test } from 'vitest'
import { stageDays, interviewText, hiredOf } from './recruitFlow.js'
test('วันรอ นัดสัมภาษณ์ และจำนวนที่รับแล้ว', () => {
  expect(stageDays({ appliedDate: '2026-12-01', stageAt: '2026-12-20' }, '2026-12-29')).toBe(9)
  expect(stageDays({ appliedDate: '2026-12-01' }, '2026-12-29')).toBe(28)
  expect(stageDays({}, '2026-12-29')).toBe(0)
  expect(interviewText({ interviewDate: '2027-01-05', interviewTime: '10:00', interviewer: 'กมล' })).toBe('05/01/2570 10:00 น. กับกมล')
  expect(hiredOf([{ jobId: 'a', status: 'hired' }, { jobId: 'a', status: 'offer' }, { jobId: 'b', status: 'hired' }], 'a')).toBe(1)
})
