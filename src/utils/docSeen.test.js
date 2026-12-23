import { describe, it, expect } from 'vitest'
import { docSeen } from './docReader.js'

const see = (owner) => !String(owner || '').trim() || owner === 'วิภา'
const custs = { a: { id: 'a', assignedTo: 'วิภา' }, b: { id: 'b', assignedTo: 'เอก' } }
const by = id => custs[id]

describe('docSeen — ประวัติเอกสารของเซลส์ (v1.0.2823)', () => {
  it('shop-wide documents are visible to everyone', () => {
    expect(docSeen({ category: 'campaign', byName: 'เอก' }, see, by)).toBe(true)
    expect(docSeen({ category: 'price_list', byName: 'เอก' }, see, by)).toBe(true)
  })
  it('hides another seller\'s customer documents, saved or not', () => {
    expect(docSeen({ category: 'customer_doc', byName: 'เอก', savedTo: { customerId: 'b' } }, see, by)).toBe(false)
    expect(docSeen({ category: 'customer_doc', byName: 'เอก', customerName: 'มานะ' }, see, by)).toBe(false)
    expect(docSeen({ category: 'other', byName: 'เอก', customerName: 'มานะ' }, see, by)).toBe(false)
  })
  it('shows own documents and documents an admin added for own customers', () => {
    expect(docSeen({ category: 'customer_doc', byName: 'วิภา' }, see, by)).toBe(true)
    expect(docSeen({ category: 'finance_result', byName: 'ธุรการ', savedTo: { customerId: 'a' } }, see, by)).toBe(true)
  })
  it('other roles see everything', () => {
    expect(docSeen({ category: 'customer_doc', byName: 'เอก', savedTo: { customerId: 'b' } }, () => true, by)).toBe(true)
  })
})
