import { describe, it, expect } from 'vitest'
import { probationDates, probationList } from './probation.js'

describe('probation (v1.0.3015)', () => {
  it('day 120 and decide-by (30 days notice before)', () => {
    expect(probationDates('2026-09-01')).toEqual({ day120: '2026-12-29', decideBy: '2026-11-29' })
    expect(probationDates('')).toBe(null)
  })
  it('lists probation staff near the decision date only', () => {
    const staff = [
      { id: 'a', firstName: 'ใกล้', startDate: '2026-09-01', status: 'probation' },
      { id: 'b', firstName: 'เพิ่งเริ่ม', startDate: '2026-12-01', status: 'probation' },
      { id: 'c', firstName: 'บรรจุแล้ว', startDate: '2026-09-01', status: 'active' },
      { id: 'd', firstName: 'เลยแล้ว', startDate: '2026-08-01', status: 'probation' },
    ]
    const l = probationList(staff, '2026-12-25')
    expect(l.map(x => [x.name, x.left120, x.passed120])).toEqual([['เลยแล้ว', -27, true], ['ใกล้', 4, false]])
  })
})

import { probationLine } from './probation.js'
describe('probationLine', () => {
  it('only decision-soon items before day 120', () => {
    expect(probationLine([{ name: 'A', day120: '2026-12-29', leftDecide: -26, left120: 4 }, { name: 'B', day120: '2027-02-01', leftDecide: 10, left120: 40 }, { name: 'C', day120: '2026-11-28', leftDecide: -57, left120: -27 }]))
      .toBe('⏳ ทดลองงานใกล้ครบ 120 วัน: A (ครบ 29/12) — บรรจุหรือแจ้งไม่ผ่านก่อนวันครบ ไม่งั้นเลิกจ้างต้องจ่ายค่าชดเชย')
    expect(probationLine([])).toBe('')
  })
})
