import { describe, it, expect } from 'vitest'
import { addRecent, readRecentCustomers, pushRecentCustomer, clearRecentCustomers } from './recentCustomers.js'

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }

describe('recentCustomers (v1.0.2179)', () => {
  it('most recent first, no duplicates, max 8', () => {
    let l = []
    for (let i = 0; i < 10; i++) l = addRecent(l, { id: 'c' + i, firstName: 'ชื่อ' + i })
    expect(l).toHaveLength(8)
    expect(l[0]).toEqual({ id: 'c9', name: 'ชื่อ9' })
    l = addRecent(l, { id: 'c5', firstName: 'ห้า', lastName: 'ใจดี' })
    expect(l[0]).toEqual({ id: 'c5', name: 'ห้า ใจดี' })
    expect(l.filter(x => x.id === 'c5')).toHaveLength(1)
    expect(addRecent(l, null)).toBe(l)
  })
  it('stores in device storage', () => {
    const s = mem()
    pushRecentCustomer({ id: 'a', firstName: 'เอ' }, s)
    expect(readRecentCustomers(s)).toEqual([{ id: 'a', name: 'เอ' }])
    clearRecentCustomers(s)
    expect(readRecentCustomers(s)).toEqual([])
  })
})
