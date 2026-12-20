import { describe, it, expect } from 'vitest'
import { rivalNeedQuote } from './quoteQuestions.js'

describe('rivalNeedQuote (v1.0.2521)', () => {
  const R = { dealer: 'โชว์รูม X', brand: 'DEEPAL', model: 'S07', discount: 50000 }
  const cust = [{ id: 'C1', firstName: 'วิภา', lastName: 'สุขใจ', phone: '0812345678', assignedTo: 'บี' }, { id: 'C2', firstName: 'มานี', lastName: 'ดีใจ' }, { id: 'C3', firstName: 'ปิติ', bookingDate: '2026-12-10' }]
  const docs = [
    { id: 'd1', category: 'rival_quote', rival: R, status: 'saved', savedTo: { customerId: 'C1', customerName: 'วิภา สุขใจ' }, createdAt: '2026-12-18T03:00:00Z', byName: 'บี' },
    { id: 'd0', category: 'rival_quote', rival: R, status: 'saved', savedTo: { customerId: 'C1' }, createdAt: '2026-12-10T03:00:00Z' },
    { id: 'd2', category: 'rival_quote', rival: R, status: 'read', customerName: 'มานี ดีใจ', createdAt: '2026-12-19T03:00:00Z' },
    { id: 'd3', category: 'rival_quote', rival: R, status: 'saved', savedTo: { customerId: 'C3' }, createdAt: '2026-12-19T03:00:00Z' },
    { id: 'd4', category: 'rival_quote', rival: R, status: 'saved', customerName: 'ไกลมาก', createdAt: '2026-11-01T03:00:00Z' },
    { id: 'd5', category: 'campaign', createdAt: '2026-12-19T03:00:00Z' },
  ]
  it('lists customers who brought a rival quote and have no quote of ours since', () => {
    const r = rivalNeedQuote(docs, [], cust, '2026-12-20')
    expect(r.map(x => x.name)).toEqual(['มานี ดีใจ', 'วิภา สุขใจ'])
    expect(r[1]).toMatchObject({ dealer: 'โชว์รูม X', model: 'DEEPAL S07', discount: 50000, date: '2026-12-18', by: 'บี' })
  })
  it('our quote after the rival quote clears it; one before does not', () => {
    expect(rivalNeedQuote(docs, [{ customerId: 'C1', createdDate: '2026-12-19', status: 'sent' }], cust, '2026-12-20').map(x => x.name)).toEqual(['มานี ดีใจ'])
    expect(rivalNeedQuote(docs, [{ customerId: 'C1', createdDate: '2026-12-15', status: 'sent' }], cust, '2026-12-20').map(x => x.name)).toEqual(['มานี ดีใจ', 'วิภา สุขใจ'])
  })
})
