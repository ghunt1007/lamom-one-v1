import { describe, it, expect } from 'vitest'
import { ssoInDue, ssoOutDue, ssoRegList } from './ssoReg.js'

describe('ssoReg (v1.0.3011)', () => {
  it('due dates: in = start + 30 days, out = 15th of next month', () => {
    expect(ssoInDue('2026-12-10')).toBe('2027-01-09')
    expect(ssoOutDue('2026-12-31')).toBe('2027-01-15')
    expect(ssoOutDue('2026-11-03')).toBe('2026-12-15')
    expect(ssoOutDue('')).toBe('')
  })
  it('lists new hires and leavers not yet reported, oldest due first', () => {
    const staff = [
      { id: 'a', firstName: 'ใหม่', lastName: 'หนึ่ง', startDate: '2026-12-01' },
      { id: 'b', firstName: 'แจ้งแล้ว', startDate: '2026-12-01', ssoInAt: '2026-12-05' },
      { id: 'c', firstName: 'เก่า', startDate: '2026-01-01' },
      { id: 'd', firstName: 'ยังไม่เริ่ม', startDate: '2027-01-05' },
      { id: 'e', firstName: 'ไม่มีวันเริ่ม' },
    ]
    const offboard = [{ id: 'o1', name: 'ออก หนึ่ง', lastDay: '2026-12-20' }, { id: 'o2', name: 'ยังไม่ออก', lastDay: '2027-01-20' }, { id: 'o3', name: 'แจ้งแล้ว', lastDay: '2026-12-01', ssoOutAt: 'x' }]
    const list = ssoRegList({ staff, offboard, today: '2026-12-25' })
    expect(list.map(x => [x.kind, x.name, x.due, x.daysLeft])).toEqual([
      ['in', 'ใหม่ หนึ่ง', '2026-12-31', 6],
      ['out', 'ออก หนึ่ง', '2027-01-15', 21],
    ])
  })
  it('overdue shows negative days left', () => {
    const list = ssoRegList({ staff: [{ id: 'a', name: 'X', startDate: '2026-11-01' }], today: '2026-12-25' })
    expect(list[0].daysLeft).toBe(-24)
  })
})

import { ssoDueLine } from './ssoReg.js'
describe('ssoDueLine', () => {
  it('only items due within 3 days or overdue', () => {
    expect(ssoDueLine([{ kind: 'in', name: 'A', due: '2026-12-27', daysLeft: 2 }, { kind: 'out', name: 'B', due: '2027-01-15', daysLeft: 21 }, { kind: 'out', name: 'C', due: '2026-12-15', daysLeft: -10 }]))
      .toBe('🛡 แจ้งประกันสังคม: แจ้งเข้า A (ภายใน 27/12/2569) · แจ้งออก C (เลยกำหนด 10 วัน)')
    expect(ssoDueLine([])).toBe('')
  })
})
