import { describe, it, expect } from 'vitest'
import { isDenied, handoffRecord, handoffNotice, performHandoff, handoffDetail } from './docHandoff.js'
import { approvalItems, approvalCounts, canDecide, approvalResultNotice } from './approvals.js'

const fin = handoffRecord({ kind: 'fin', id: 'f1', label: 'ผลไฟแนนซ์', data: { status: 'approved', loanAmount: 900000, commission: 5 }, before: { status: 'submitted' }, followup: { customerId: 'c1' } }, { by: 'เอ', aiDocId: 'd1', today: '2026-12-22' })
const deps = (rows, w = []) => ({ w, create: async (c, d) => { w.push([c, d]); return 'n1' }, update: async (c, id, d) => { w.push([c, id, d]) }, load: async (c, id) => rows[`${c}/${id}`] || null })

describe('docHandoff (v1.0.2753)', () => {
  it('isDenied', () => {
    expect(isDenied({ code: 'permission-denied' })).toBe(true)
    expect(isDenied(new Error('Missing or insufficient permissions.'))).toBe(true)
    expect(isDenied(new Error('network'))).toBe(false)
  })
  it('joins the approvals queue; managers only', () => {
    const d = { ...fin, id: 'Ab12cX' }
    expect(approvalItems({ mgr: [d] })).toMatchObject([{ key: 'mgr', col: 'manager_requests', who: 'เอ', what: 'ผลไฟแนนซ์', detail: 'อนุมัติ · ยอดจัด 900,000 บาท' }])
    expect(approvalCounts({ mgr: [d] })[0]).toMatchObject({ key: 'mgr', n: 1 })
    expect(canDecide('manager', 'mgr')).toBe(true)
    expect(canDecide('finance', 'mgr')).toBe(false)
    expect(approvalResultNotice('mgr', d, true)).toMatchObject({ names: ['เอ'], link: '/finance/application' })
    expect(handoffNotice(fin)).toMatchObject({ type: 'approval', roles: ['manager'] })
  })
  it('writes only allowed fields, follow-up, and links back to the document for undo', async () => {
    const d = deps({ 'finance_applications/f1': { status: 'submitted' }, 'ai_documents/d1': { savedTo: { noteId: 'x' } } })
    expect((await performHandoff(fin, d)).done).toBe(true)
    expect(d.w).toEqual([
      ['finance_applications', 'f1', { status: 'approved', loanAmount: 900000 }],
      ['followups', { customerId: 'c1' }],
      ['ai_documents', 'd1', { savedTo: { noteId: 'x', finResult: { id: 'f1', before: { status: 'submitted' }, followupId: 'n1' } } }],
    ])
  })
  it('never overwrites newer data, ignores unknown kinds, throws when the write fails', async () => {
    const run = async (req, rows) => { const d = deps(rows); return [(await performHandoff(req, d)).done, d.w.length] }
    expect(await run(fin, { 'finance_applications/f1': { status: 'rejected' } })).toEqual([false, 0])
    expect(await run(fin, {})).toEqual([false, 0])
    const tr = { kind: 'trade', targetId: 't', data: { offerPrice: 300000 }, before: { offerPrice: '' } }
    expect(await run(tr, { 'trade_ins/t': { offerPrice: 280000 } })).toEqual([false, 0])
    expect(await run(tr, { 'trade_ins/t': { offerPrice: 0 } })).toEqual([true, 1])
    expect(await run({ kind: 'users', targetId: 't', data: { role: 'owner' } }, { 'users/t': {} })).toEqual([false, 0])
    await expect(performHandoff(fin, { ...deps({ 'finance_applications/f1': { status: 'submitted' } }), update: async () => { throw new Error('x') } })).rejects.toThrow()
  })
  it('detail shows the real values to be written', () => {
    expect(handoffDetail({ kind: 'trade', data: { deleted: true } })).toBe('ลบรายการนี้')
  })
})

describe('delete confirmed knowledge (v1.0.2763)', () => {
  const req = { kind: 'kb', targetId: 'K1', data: { deleted: true, deletedAt: 't', role: 'x' }, label: 'ลบความรู้: ก' }
  it('updates the article instead of creating one, and says so to the manager', async () => {
    const w = []
    const out = await performHandoff(req, { create: async () => { w.push('create'); return 'n' }, update: async (...a) => w.push(a), load: async () => ({ id: 'K1', title: 'ก' }) })
    expect(out.done).toBe(true); expect(w).toEqual([['kb_articles', 'K1', { deleted: true, deletedAt: 't' }]])
    expect(handoffDetail(req)).toContain('ลบความรู้')
  })
  it('already gone → nothing written', async () => {
    expect((await performHandoff(req, { create: async () => 'n', update: async () => { throw new Error('no') }, load: async () => ({ deleted: true }) })).done).toBe(false)
  })
})
