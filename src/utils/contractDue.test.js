import { describe, it, expect } from 'vitest'
import { contractsDue, contractDueText } from './contractDue.js'

describe('contractsDue (v1.0.3084)', () => {
  const S = [
    { firstName: 'เอ', lastName: 'ก', contractEndDate: '2027-01-10' },
    { firstName: 'บี', lastName: 'ข', contractEndDate: '2026-12-20' },
    { firstName: 'ซี', lastName: 'ค', contractEndDate: '2027-06-01' },
    { firstName: 'ดี', lastName: 'ง', contractEndDate: '2026-12-01', status: 'inactive' },
    { firstName: 'อี', lastName: 'จ' },
  ]
  it('within 30 days or already ended, active only, sorted', () => {
    const r = contractsDue(S, '2026-12-25')
    expect(r.map(x => [x.name, x.left])).toEqual([['บี ข', -5], ['เอ ก', 16]])
    expect(contractDueText(r[0])).toBe('บี ข สัญญาจ้างหมดแล้ว 20/12/2569 (เลยมา 5 วัน) แต่ยังทำงานอยู่ — ต่อสัญญาหรือแจ้งสิ้นสุด')
    expect(contractDueText(r[1])).toContain('อีก 16 วัน')
  })
})

import { hrDueText } from './hrAsk.js'
describe('hrDueText includes contracts (v1.0.3084)', () => {
  it('lists', () => {
    const t = hrDueText({ staff: [{ firstName: 'บี', lastName: 'ข', contractEndDate: '2026-12-30', startDate: '2020-01-01', ssoInAt: '2020-01-02' }], today: '2026-12-25' })
    expect(t).toContain('📝 สัญญาจ้างใกล้หมด')
    expect(t).toContain('บี ข สัญญาจ้างหมด 30/12/2569 (อีก 5 วัน)')
  })
})
