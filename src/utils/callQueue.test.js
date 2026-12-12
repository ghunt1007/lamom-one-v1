import { describe, it, expect } from 'vitest'
import { buildCallQueue, custName } from './callQueue.js'

const cs = [
  { id: 'a', firstName: 'ทดสอบ', lastName: 'หนึ่ง', phone: '081-000-0001' },
  { id: 'b', name: 'ทดสอบสอง', phone: '0810000002' },
  { id: 'c', firstName: 'ไม่มีเบอร์', phone: '' },
]

describe('buildCallQueue', () => {
  it('keeps page order, removes duplicates (first section wins) and customers without phone', () => {
    const q = buildCallQueue([{ cid: 'b', why: 'ลีดใหม่' }, { cid: 'a', why: 'ไม่ได้ติดตาม' }, { cid: 'b', why: 'Hot' }, { cid: 'c' }, { cid: 'zz' }], cs)
    expect(q.map(x => x.c.id)).toEqual(['b', 'a'])
    expect(q[0].why).toBe('ลีดใหม่')
  })
  it('handles empty input', () => {
    expect(buildCallQueue(null, cs)).toEqual([])
    expect(buildCallQueue([{ cid: 'a' }], null)).toEqual([])
  })
  it('names customers', () => {
    expect(custName(cs[0])).toBe('ทดสอบ หนึ่ง')
    expect(custName(cs[1])).toBe('ทดสอบสอง')
    expect(custName({})).toBe('ลูกค้า')
  })
})
