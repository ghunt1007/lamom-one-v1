import { describe, it, expect } from 'vitest'
import { leftButActive } from './leftActive.js'

describe('leftButActive', () => {
  it('finds inactive staff whose linked login is still active', () => {
    const staff = [
      { firstName: 'เอ', lastName: 'ออกแล้ว', status: 'inactive', uid: 'u1' },
      { firstName: 'บี', lastName: 'ออกแล้ว', status: 'inactive', uid: 'u2' },
      { firstName: 'ซี', lastName: 'ทำงาน', status: 'active', uid: 'u3' },
      { firstName: 'ดี', lastName: 'ออก', status: 'inactive' },
      { firstName: 'อี', lastName: 'ซ้ำ', status: 'inactive', uid: 'u1' },
      { firstName: 'เอฟ', lastName: 'ลบ', status: 'inactive', uid: 'u4', deleted: true },
    ]
    const users = [{ id: 'u1', email: 'a@x.test' }, { id: 'u2', active: false }, { id: 'u3' }, { id: 'u4' }]
    expect(leftButActive(staff, users)).toEqual([{ uid: 'u1', name: 'เอ ออกแล้ว', email: 'a@x.test' }])
  })
  it('empty input', () => { expect(leftButActive()).toEqual([]) })
})
