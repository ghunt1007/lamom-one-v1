import { describe, it, expect } from 'vitest'
import { pendingItemsText, findApprovalByCode, approvalResultNotice, apprCode } from './approvals.js'

describe('approvals codes (v1.0.1802)', () => {
  const data = {
    ot: [{ id: 'AbCdE123', staff: 'เอ', hours: 3, date: '2026-12-05', status: 'pending' }, { id: 'zzzzz9', status: 'approved' }],
    refund: [{ id: 'q1w2e3r4', customer: 'ลูกค้า1', type: 'คืนมัดจำ', amount: 5000, requestedBy: 'บี', byUid: 'u9', status: 'pending' }],
  }
  it('lists pending with codes', () => {
    const t = pendingItemsText('ot', data.ot)
    expect(t).toContain('OT รออนุมัติ 1 รายการ')
    expect(t).toContain('OT 3 ชม. 05/12/2026')
    expect(t).toContain('อนุมัติ abcde')
    expect(pendingItemsText('refund', data.refund)).toContain('คืนมัดจำ ฿5,000 · ลูกค้า ลูกค้า1')
    expect(pendingItemsText('ot', [])).toBe('')
  })
  it('finds by code and builds result notice', () => {
    expect(apprCode('q1-w2e3')).toBe('q1w2e')
    const m = findApprovalByCode(data, 'Q1W2E')
    expect(m.length).toBe(1); expect(m[0].key).toBe('refund')
    const n = approvalResultNotice('refund', m[0].doc, true)
    expect(n.uids).toEqual(['u9']); expect(n.names).toEqual(['บี']); expect(n.title).toContain('✅ อนุมัติคืนมัดจำ ฿5,000')
    expect(findApprovalByCode(data, 'zzzzz')).toEqual([])
    expect(approvalResultNotice('ot', data.ot[0], false).title).toContain('❌ ไม่อนุมัติOT 3 ชม.')
  })
})
