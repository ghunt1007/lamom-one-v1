import { describe, it, expect } from 'vitest'
import { isDenied, docsToConfirm, handoffNotice, confirmHandoff, handoffDetail } from './docHandoff.js'

const fin = { kind: 'fin', id: 'f1', label: 'x', data: { status: 'approved', loanAmount: 900000, commission: 5 }, before: { status: 'submitted' }, followup: { customerId: 'c1' } }
const deps = (row, w = []) => ({ w, createDoc: async (c, d) => { w.push([c, d]); return 'n1' }, updateDocData: async (c, id, d) => { w.push([c, id, d]) }, load: async () => row })

describe('docHandoff (v1.0.2752)', () => {
  it('isDenied', () => {
    expect(isDenied({ code: 'permission-denied' })).toBe(true)
    expect(isDenied(new Error('Missing or insufficient permissions.'))).toBe(true)
    expect(isDenied(new Error('network'))).toBe(false)
  })
  it('finance confirms finance results only, seller nothing', () => {
    const docs = [{ id: 'a', needOk: [{ kind: 'kb' }, fin] }, { id: 'b', needOk: null }, { id: 'c', deleted: true, needOk: [fin] }]
    expect(docsToConfirm(docs, { finance: true })).toMatchObject([{ doc: { id: 'a' }, items: [{ kind: 'fin', i: 1 }] }])
    expect(docsToConfirm(docs, { manager: true })[0].items).toHaveLength(2)
    expect(docsToConfirm(docs, {})).toEqual([])
  })
  it('notice goes to finance only when there is a finance result', () => {
    expect(handoffNotice([fin], { docId: 'a' }).roles).toEqual(['manager', 'finance'])
    expect(handoffNotice([{ kind: 'kb', label: 'k' }], { docId: 'a' })).toMatchObject({ roles: ['manager'], link: '/ai/doc-reader?ok=a' })
    expect(handoffNotice([])).toBeNull()
  })
  it('writes only allowed fields and creates the follow-up', async () => {
    const d = deps({ id: 'f1', status: 'submitted' })
    const out = await confirmHandoff(fin, d)
    expect(d.w).toEqual([['finance_applications', 'f1', { status: 'approved', loanAmount: 900000 }], ['followups', { customerId: 'c1' }]])
    expect(out.savedTo.finResult).toEqual({ id: 'f1', before: { status: 'submitted' }, followupId: 'n1' })
  })
  it('never overwrites a newer decision or price, ignores unknown kinds', async () => {
    const a = deps({ id: 'f1', status: 'rejected' }); expect((await confirmHandoff(fin, a)).line).toContain('ไม่ได้เขียนทับ'); expect(a.w).toEqual([])
    const b = deps({ id: 't', offerPrice: 280000 }); await confirmHandoff({ kind: 'trade', id: 't', data: { offerPrice: 300000 } }, b); expect(b.w).toEqual([])
    const c = deps({ id: 't' }); await confirmHandoff({ kind: 'users', id: 't', data: { role: 'owner' } }, c); expect(c.w).toEqual([])
  })
  it('detail shows the real values to be written', () => {
    expect(handoffDetail(fin)).toBe('อนุมัติ · ยอดจัด 900,000 บาท')
    expect(handoffDetail({ kind: 'trade', data: { deleted: true } })).toBe('ลบรายการนี้')
  })
})
