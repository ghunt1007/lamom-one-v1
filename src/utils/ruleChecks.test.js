import { it, expect } from 'vitest'
import { addMonths, checkPatch, checkGroups } from './ruleChecks.js'
it('กดผ่านแล้วนัดรอบถัดไปตามรอบ และแบ่งกลุ่มถูก', () => {
  expect(addMonths('2026-08-31', 6)).toBe('2027-02-28'); expect(addMonths('2026-12-29', 1)).toBe('2027-01-29')
  expect(checkPatch({ every: 12 }, 'pass', '2026-12-29')).toEqual({ status: 'pass', lastCheck: '2026-12-29', nextCheck: '2027-12-29' })
  expect(checkPatch({}, 'pass', '2026-12-29').nextCheck).toBe('')
  expect(checkPatch({ every: 1 }, 'fail', '2026-12-29')).toEqual({ status: 'fail', lastCheck: '2026-12-29' })
  const g = checkGroups([{ id: 1, status: 'fail' }, { id: 2, status: 'pass', nextCheck: '2026-12-01' }, { id: 3, status: 'pass', nextCheck: '2027-12-01' }, { id: 4, status: 'na', nextCheck: '2027-01-05' }, { id: 5, status: 'na' }, { id: 6, status: 'pass', nextCheck: '' }], '2026-12-29')
  expect([g.fix, g.due, g.ok].map(x => x.map(c => c.id))).toEqual([[1], [2, 5], [4, 3, 6]])
})
