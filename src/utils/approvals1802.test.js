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

import { approvalItems, decisionFields } from './approvals.js'
describe('approvalItems (v1.0.1803)', () => {
  it('flattens all sources', () => {
    const it2 = approvalItems({
      discount: [{ id: 'd1', sales: 'เอ', discount: 30000, discPct: 3.3, customer: 'สมชาย', status: 'pending' }],
      leave: [{ id: 'l1', staff: 'บี', type: 'sick', from: '2026-12-05', to: '2026-12-05', days: 1, status: 'pending' }, { id: 'l2', status: 'approved' }],
      petty: [{ id: 'p1', by: 'ซี', amount: 300, desc: 'น้ำมัน', status: 'pending' }],
    })
    expect(it2.map(x => x.key)).toEqual(['discount', 'leave', 'petty'])
    expect(it2[0].what).toBe('ส่วนลด ฿30,000 (3.3%)')
    expect(it2[1].what).toBe('ลาป่วย 05/12/2026 (1 วัน)')
    expect(decisionFields('discount', true, 'x')).toEqual({ status: 'approved', approver: 'x' })
    expect(decisionFields('leave', false, 'x')).toEqual({ status: 'rejected' })
    expect(decisionFields('ot', false, 'x')).toEqual({ status: 'rejected', approvedBy: 'x' })
  })
})

import { approvalLineForRole } from './approvals.js'
describe('approvalLineForRole (v1.0.1804)', () => {
  const counts = [{ key: 'discount', icon: '💰', label: 'ส่วนลด', n: 2 }, { key: 'leave', icon: '🏖', label: 'ลา', n: 1 }, { key: 'petty', icon: '🪙', label: 'เงินสดย่อย', n: 3 }]
  it('filters by role', () => {
    expect(approvalLineForRole(counts, 'manager', 'https://a')).toContain('อนุมัติรวดเดียว: https://a/crm/command')
    expect(approvalLineForRole(counts, 'manager')).toBe('📥 รอคุณอนุมัติ 6: 💰 ส่วนลด 2 · 🏖 ลา 1 · 🪙 เงินสดย่อย 3')
    expect(approvalLineForRole(counts, 'hr', 'https://a/')).toBe('📥 รอคุณอนุมัติ 1: 🏖 ลา 1\n👉 https://a/hr/leave')
    expect(approvalLineForRole(counts, 'finance')).toContain('เงินสดย่อย 3')
    expect(approvalLineForRole(counts, 'sales')).toBe('')
  })
})

import { canDecide, approvalDecisionNotice, sourceByCol } from './approvals.js'
import { apprRefFor } from './handoffNotice.js'
describe('decide from notice (v1.0.1813)', () => {
  it('permissions and notices', () => {
    expect(canDecide('hr', 'leave')).toBe(true)
    expect(canDecide('hr', 'discount')).toBe(false)
    expect(canDecide('finance', 'petty')).toBe(true)
    expect(canDecide('manager', 'discount')).toBe(true)
    expect(canDecide('sales', 'leave')).toBe(false)
    expect(sourceByCol('leave_requests').key).toBe('leave')
    expect(approvalDecisionNotice('discount', { customer: 'ก', discount: 1000, sales: 'เอ' }, true, 'บอส').title).toContain('✅ อนุมัติส่วนลด')
    expect(approvalDecisionNotice('leave', { staff: 'บี', type: 'sick', from: '2026-12-06' }, false, 'บอส').title).toContain('❌ ไม่อนุมัติ')
    expect(apprRefFor({ apprRef: 'leave_requests/Ab12' })).toEqual({ col: 'leave_requests', id: 'Ab12', role: '' })
    expect(apprRefFor({ apprRef: '../x' })).toBe(null)
  })
})

import { requestedAt, waitLabel } from './approvals.js'
describe('wait label (v1.0.1819)', () => {
  it('formats waiting time', () => {
    const now = Date.parse('2026-12-06T10:00:00Z')
    expect(waitLabel('2026-12-06T09:30:00Z', now)).toBe('เพิ่งยื่น')
    expect(waitLabel('2026-12-06T05:00:00Z', now)).toBe('รอ 5 ชม.')
    expect(waitLabel('2026-12-03T10:00:00Z', now)).toBe('รอ 3 วัน')
    expect(waitLabel('', now)).toBe('')
    expect(requestedAt({ date: '2026-12-01' })).toBe('2026-12-01')
    expect(requestedAt({ createdAt: '2026-12-02T01:00:00Z', date: '2026-12-01' })).toBe('2026-12-02T01:00:00Z')
  })
})

import { parseDiscRequest, discRequestRecord } from './discountApproval.js'
describe('parseDiscRequest (v1.0.1821)', () => {
  it('parses amounts', () => {
    expect(parseDiscRequest('ขอส่วนลด สมชาย S07 30,000')).toEqual({ customer: 'สมชาย', modelText: 'S07', amount: 30000 })
    expect(parseDiscRequest('ขออนุมัติส่วนลด คุณสมหญิง DEEPAL S05 3หมื่น')).toEqual({ customer: 'สมหญิง', modelText: 'DEEPAL S05', amount: 30000 })
    expect(parseDiscRequest('ขอส่วนลด สมชาย')).toBe(null)
    expect(discRequestRecord({ customer: 'ก', model: 'S07', listPrice: 1000000, amount: 30000, sales: 'เอ', today: '2026-12-06' }).discPct).toBe(3)
    expect(discRequestRecord({ customer: 'ก', model: 'S07', listPrice: 100000, amount: 30000, sales: 'เอ', today: '2026-12-06' })).toBe(null)
  })
})

import { approvalCounts, approvalsText, approvalLineForRole as alr, oldestDays } from './approvals.js'
describe('oldest waiting (v1.0.1825)', () => {
  it('reports the longest wait', () => {
    const now = Date.parse('2026-12-06T02:00:00Z')
    const c = approvalCounts({ leave: [{ status: 'pending', createdAt: '2026-12-02T03:00:00Z' }, { status: 'pending', createdAt: '2026-12-05T03:00:00Z' }], ot: [{ status: 'pending', date: '2026-12-01' }, { status: 'approved', date: '2026-11-01' }] })
    expect(c.find(x => x.key === 'ot').oldest).toBe('2026-12-01')
    expect(oldestDays(c, now)).toBe(5)
    expect(oldestDays([{ oldest: '' }], now)).toBe(0)
    expect(approvalsText(c)).toMatch(/ค้างนานสุด \d+ วัน/)
    expect(alr(c, 'hr')).toMatch(/ค้างนานสุด \d+ วัน/)
  })
})

describe('approver map matches firestore rules (v1.0.1850)', () => {
  it('finance cannot decide expense claims / expense approvals', () => {
    expect(canDecide('finance', 'expense')).toBe(false)
    expect(canDecide('finance', 'expappr')).toBe(false)
    expect(canDecide('finance', 'refund')).toBe(true)
    expect(canDecide('hr', 'expense')).toBe(true)
  })
})

import { pendingItemsText as pit1855 } from './approvals.js'
describe('pending items oldest first (v1.0.1855)', () => {
  it('sorts by request time', () => {
    const t = pit1855('ot', [{ id: 'b2222', staff: 'บี', hours: 1, status: 'pending', createdAt: '2026-12-05T00:00:00Z' }, { id: 'a1111', staff: 'เอ', hours: 2, status: 'pending', createdAt: '2026-12-01T00:00:00Z' }])
    expect(t.indexOf('เอ')).toBeLessThan(t.indexOf('บี'))
  })
})
