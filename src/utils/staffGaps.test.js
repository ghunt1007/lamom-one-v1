import { describe, it, expect } from 'vitest'
import { staffGaps, staffGapsOf } from './staffGaps.js'

describe('staffGaps', () => {
  it('flags missing id / bank / start date for active staff only', () => {
    const r = staffGaps([
      { id: 'a', firstName: 'เอ', nationalId: '1-2345-67890-12-3', bankAccount: '123', startDate: '2025-01-01' },
      { id: 'b', firstName: 'บี', nationalId: '123', startDate: '2025-01-01' },
      { id: 'c', firstName: 'ซี', status: 'inactive' },
      { id: 'd', firstName: 'ดี', deleted: true },
    ])
    expect(r.list).toEqual([{ id: 'b', name: 'บี', missing: ['เลขบัตร', 'บัญชีธนาคาร'] }])
    expect(r.counts).toEqual({ 'เลขบัตร': 1, 'บัญชีธนาคาร': 1 })
  })
  it('without PII rights checks start date only', () => {
    expect(staffGapsOf({}, false)).toEqual(['วันเริ่มงาน'])
  })
})
