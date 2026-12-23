import { describe, it, expect, vi } from 'vitest'
const upd = vi.fn(async () => {})
vi.mock('../core/db.js', () => ({ listDocs: vi.fn(async () => [{ id: 'f1', status: 'pending', sourceQuotationId: 'q1' }, { id: 'f2', status: 'done', sourceQuotationId: 'q1' }, { id: 'f3', status: 'pending', deleted: true, sourceQuotationId: 'q1' }, { id: 'f4', status: 'pending', sourceQuotationId: 'q9' }]), updateDocData: (...a) => upd(...a) }))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
import { closeQuoteFollowupsFor } from './leadFollowups.js'

describe('closeQuoteFollowupsFor (v1.0.1950)', () => {
  it('closes only pending follow-ups of that quote', async () => {
    expect(await closeQuoteFollowupsFor('q1', 'ลูกค้าจองแล้ว')).toBe(1)
    expect(upd).toHaveBeenCalledWith('followups', 'f1', { status: 'done', result: 'ลูกค้าจองแล้ว' })
    expect(await closeQuoteFollowupsFor('')).toBe(0)
  })
})
