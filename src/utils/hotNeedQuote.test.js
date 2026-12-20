import { describe, it, expect } from 'vitest'
import { hotNeedQuote } from './quoteQuestions.js'

const T = '2026-12-20'
const cs = [
  { id: 'a', name: 'เอ', temperature: 'hot', stage: 'lead', phone: '0811111111', createdAt: '2026-12-10' },
  { id: 'b', name: 'บี', temperature: 'hot', stage: 'pp', phone: '0822222222', createdAt: '2026-12-18' },
  { id: 'c', name: 'ซี', temperature: 'warm', stage: 'lead' },
  { id: 'd', name: 'ดี', temperature: 'hot', stage: 'booking' },
  { id: 'e', name: 'อี', temperature: 'hot', stage: 'lead', isLost: true },
  { id: 'f', name: 'เอฟ', temperature: 'hot', stage: 'lead', phone: '0833333333' },
]

describe('hotNeedQuote', () => {
  it('lists hot open customers without a quote, newest first', () => {
    expect(hotNeedQuote(cs, [], T).map(x => x.c.id)).toEqual(['b', 'a', 'f'])
  })
  it('a quote by id or phone in 60 days counts', () => {
    const q = [{ customerId: 'a', createdDate: '2026-12-01' }, { phone: '083-333-3333', createdDate: '2026-11-30' }]
    expect(hotNeedQuote(cs, q, T).map(x => x.c.id)).toEqual(['b'])
  })
  it('old or cancelled quotes do not count', () => {
    const q = [{ customerId: 'a', createdDate: '2026-09-01' }, { customerId: 'b', createdDate: '2026-12-19', status: 'cancelled' }]
    expect(hotNeedQuote(cs, q, T).map(x => x.c.id)).toEqual(['b', 'a', 'f'])
  })
  it('skip list and limit', () => {
    expect(hotNeedQuote(cs, [], T, { skip: ['b'], limit: 1 }).map(x => x.c.id)).toEqual(['a'])
  })
  it('no today → empty', () => { expect(hotNeedQuote(cs, [], '')).toEqual([]) })
})
