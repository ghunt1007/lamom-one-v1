import { describe, it, expect } from 'vitest'
import { myRecentRequests } from './approvals.js'
describe('myRecentRequests (v1.0.1840)', () => {
  it('pending first + recent results only', () => {
    const data = {
      leave: [{ id: 'a1', staff: 'เอ', type: 'sick', from: '2026-12-08', status: 'pending', createdAt: '2026-12-05T01:00:00Z' }, { id: 'a2', staff: 'เอ', type: 'personal', from: '2026-11-01', status: 'approved', updatedAt: '2026-11-02T00:00:00Z' }],
      expense: [{ id: 'e1', staffName: 'เอ', amount: 500, status: 'approved', updatedAt: '2026-12-05T03:00:00Z' }, { id: 'e2', staffName: 'บี', amount: 9, status: 'pending' }, { id: 'e3', staffName: 'เอ', amount: 7, status: 'cancelled', updatedAt: '2026-12-05T03:00:00Z' }],
    }
    const r = myRecentRequests(data, ['เอ'], '2026-12-06')
    expect(r.map(x => x.id)).toEqual(['a1', 'e1'])
    expect(r[0].pend).toBe(true)
    expect(myRecentRequests(data, [''], '2026-12-06')).toEqual([])
  })
})
