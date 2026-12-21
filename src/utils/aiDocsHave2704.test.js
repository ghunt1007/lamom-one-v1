import { describe, it, expect } from 'vitest'
import { aiDocsHaveLines } from './finDocList.js'

describe('v1.0.2704 missing docs without a finance application', () => {
  const c = { id: 'c1', firstName: 'วิภา', occupation: 'พนักงานบริษัท' }
  const docs = [
    { category: 'customer_doc', status: 'saved', savedTo: { customerId: 'c1' }, title: 'บัตรประชาชน', summary: 'สำเนาบัตรประชาชน' },
    { category: 'customer_doc', status: 'saved', savedTo: { customerId: 'c1', other: 'สมชาย' }, title: 'สลิปเงินเดือน', summary: 'สลิปเงินเดือนผู้ค้ำ' },
    { category: 'customer_doc', status: 'read', savedTo: {}, title: 'ทะเบียนบ้าน' },
  ]
  it('lists have + missing, ignores guarantor and unsaved', () => {
    const l = aiDocsHaveLines(c, docs)
    expect(l[0]).toContain('1 ไฟล์'); expect(l[0]).toContain('✅ บัตรประชาชน')
    expect(l[1]).toMatch(/ยังขาด: .*สลิปเงินเดือน/)
  })
  it('nothing read → []', () => { expect(aiDocsHaveLines({ id: 'x' }, docs)).toEqual([]) })
})

describe('v1.0.2707 docs complete but no finance app', async () => {
  const { aiDocsReadyNoApp, docsFor } = await import('./finDocList.js')
  const need = docsFor('')
  const mk = (cid, t, extra = {}) => ({ category: 'customer_doc', status: 'saved', savedTo: { customerId: cid, ...extra }, title: t, summary: '', createdAt: '2026-12-20T01:00:00Z' })
  const docs = need.map(t => mk('c1', t)).concat(need.map(t => mk('c2', t)), [mk('c3', need[0])], need.map(t => mk('c4', t, { other: 'สมชาย' })))
  const cs = [{ id: 'c1', firstName: 'เอ' }, { id: 'c2', firstName: 'บี' }, { id: 'c3', firstName: 'ซี' }, { id: 'c4', firstName: 'ดี' }, { id: 'c5', firstName: 'อี', isLost: true }]
  it('only complete, no app, not other person', () => {
    const r = aiDocsReadyNoApp(cs, docs, [{ customerId: 'c2', status: 'draft' }], { today: '2026-12-22' })
    expect(r.map(x => x.c.id)).toEqual(['c1'])
    expect(r[0].pre.documents.length).toBe(need.length)
  })
  it('old docs ignored', () => { expect(aiDocsReadyNoApp(cs, docs, [], { today: '2027-03-01' })).toEqual([]) })
})

describe('v1.0.2717 expired ID not counted from AI docs', async () => {
  const { aiDocsHaveLines, finAppPrefillFromDoc } = await import('./finDocList.js')
  const docs = [{ id: 'd1', category: 'customer_doc', status: 'saved', savedTo: { customerId: 'c1' }, title: 'บัตรประชาชน', summary: '' }]
  it('drops บัตรประชาชน when customers.idExpiry passed', () => {
    expect(finAppPrefillFromDoc({ id: 'c1' }, '', ['บัตรประชาชน']).documents).toContain('บัตรประชาชน')
    expect(finAppPrefillFromDoc({ id: 'c1', idExpiry: '2020-01-01' }, '', ['บัตรประชาชน']).documents).not.toContain('บัตรประชาชน')
    expect(aiDocsHaveLines({ id: 'c1', idExpiry: '2020-01-01' }, docs)[1]).toMatch(/ยังขาด: บัตรประชาชน/)
  })
})
