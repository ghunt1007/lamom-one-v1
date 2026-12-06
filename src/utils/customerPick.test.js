import { describe, it, expect } from 'vitest'
import { matchCustomers, uniqueByPhone } from './customerPick.js'
const cs = [
  { id: 'a', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '081-234-5678' },
  { id: 'b', firstName: 'สมวิภา', lastName: 'ใจดี', phone: '0899999999' },
  { id: 'c', firstName: 'วิภาวดี', phone: '0812345678', deleted: true },
  { id: 'd', firstName: 'มานี', phone: '0899999999' },
]
describe('matchCustomers', () => {
  it('ranks prefix over contains, skips deleted', () => {
    expect(matchCustomers(cs, 'วิภา').map(c => c.id)).toEqual(['a', 'b'])
    expect(matchCustomers(cs, 'คุณวิภา').map(c => c.id)).toEqual(['a', 'b'])
  })
  it('matches by phone', () => {
    expect(matchCustomers(cs, '0812345678').map(c => c.id)).toEqual(['a'])
    expect(matchCustomers(cs, '5678').map(c => c.id)).toEqual(['a'])
    expect(matchCustomers(cs, 'ว')).toEqual([])
  })
  it('uniqueByPhone', () => {
    expect(uniqueByPhone(cs, '0812345678')?.id).toBe('a')
    expect(uniqueByPhone(cs, '0899999999')).toBe(null)
    expect(uniqueByPhone(cs, '123')).toBe(null)
  })
})
