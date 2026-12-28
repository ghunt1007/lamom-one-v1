import { describe, it, expect } from 'vitest'
import { companyDeals, fleetValue } from './fleetDeal.js'
describe('ดีลองค์กร', () => {
  const deals = [{ company: 'บริษัท ขนส่งดี จำกัด', units: 3, unitPrice: 1000000, discount: 5, status: 'won' }, { company: 'ขนส่งดี', units: 2, status: 'proposal' }, { company: 'อื่น', units: 9, unitPrice: 1, status: 'won' }]
  it('มูลค่าหลังส่วนลด', () => { expect(fleetValue(deals[0])).toBe(2850000); expect(fleetValue({})).toBe(0) })
  it('รวมดีลของบริษัทเดียวกัน ชื่อเขียนต่างกันได้', () => expect(companyDeals('ขนส่งดี', deals)).toEqual({ units: 3, revenue: 2850000, open: 1 }))
  it('ไม่มีชื่อ = ไม่นับ', () => expect(companyDeals('', deals).units).toBe(0))
})
