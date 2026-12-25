import { describe, it, expect } from 'vitest'
import { orphanSellers } from './orphanSellers.js'
describe('orphanSellers (v1.0.3088)', () => {
  it('counts open customers of staff who left', () => {
    const staff = [{ firstName: 'เอ', lastName: 'ออก', status: 'inactive' }, { firstName: 'บี', lastName: 'อยู่' }, { firstName: 'ซี', lastName: 'ออก', status: 'inactive' }]
    const cs = [{ assignedTo: 'เอ ออก' }, { assignedTo: 'เอ  ออก' }, { assignedTo: 'บี อยู่' }, { assignedTo: 'เอ ออก', deleted: true }, { assignedTo: 'ซี ออก', stage: 'lost' }]
    expect(orphanSellers(cs, staff)).toEqual([{ name: 'เอ ออก', n: 2 }])
    expect(orphanSellers(cs, staff.slice(1, 2))).toEqual([])
  })
})
