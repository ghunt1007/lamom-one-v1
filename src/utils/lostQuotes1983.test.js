import { describe, it, expect, vi } from 'vitest'
const upd = vi.fn(async () => {})
vi.mock('../core/db.js', () => ({
  listDocs: vi.fn(async (col, filters) => {
    if (col === 'quotations') {
      const f = filters.at(-1)
      if (f[0] === 'customerId') return [{ id: 'q1', status: 'sent' }, { id: 'q3', status: 'rejected' }, { id: 'q5', status: 'accepted', bookingId: 'b1' }]
      if (f[0] === 'phone') return [{ id: 'q1', status: 'sent' }, { id: 'q2', status: 'draft' }]
    }
    if (col === 'followups') return f1(filters)
    return []
  }),
  updateDocData: (...a) => upd(...a), createDoc: vi.fn(),
}))
const f1 = filters => (filters.at(-1)[2] === 'q1' ? [{ id: 'f1', status: 'pending', sourceQuotationId: 'q1' }] : [])
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [], myEffectiveCompanyId: () => '' }))
import { closeQuotesForLostCustomer } from './leadFollowups.js'

describe('v1.0.1983 closeQuotesForLostCustomer', () => {
  it('rejects open quotes by id/phone and closes their follow-ups', async () => {
    const n = await closeQuotesForLostCustomer({ id: 'c1', phone: '0812345678' }, 'ราคา - แพงไป')
    expect(n).toBe(2)
    const q = upd.mock.calls.filter(c => c[0] === 'quotations')
    expect(q.map(c => c[1]).sort()).toEqual(['q1', 'q2'])
    expect(q[0][2]).toMatchObject({ status: 'rejected', rejectReason: 'ราคาสูงไป', resultVia: 'lost' })
    expect(upd.mock.calls.some(c => c[0] === 'followups' && c[1] === 'f1')).toBe(true)
  })
  it('no customer id → 0', async () => { expect(await closeQuotesForLostCustomer({})).toBe(0) })
})
