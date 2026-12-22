import { describe, it, expect } from 'vitest'
import { quoteEditable, pickVehicle, quotePrefill, splitAccessories, earlierQuote, reuseQuote } from './quoteCopy.js'

const CARS = [{ id: 'a', brand: 'DEEPAL', model: 'S07', variant: 'Pro' }, { id: 'b', brand: 'DEEPAL', model: 'S07', variant: 'Pro Max' }, { id: 'c', brand: 'DEEPAL', model: 'L07', variant: '' }]
describe('quoteCopy', () => {
  it('only an unseen draft is edited in place', () => {
    expect(quoteEditable({ status: 'draft' })).toBe(true)
    for (const q of [null, { status: 'sent' }, { status: 'draft', shareToken: 'x' }, { status: 'draft', bookingId: 'b' }]) expect(quoteEditable(q)).toBe(false)
  })
  it('the exact variant wins', () => {
    expect(pickVehicle(CARS, 'DEEPAL S07 Pro Max').id).toBe('b')
    expect(pickVehicle(CARS, 'deepal s07  pro').id).toBe('a')
    expect(pickVehicle(CARS, 'S07').id).toBe('a')
    expect(pickVehicle(CARS, 'DEEPAL L07 สีดำ').id).toBe('c')
    expect(pickVehicle([{ id: 'y', brand: 'Deepal', model: 'S07 (2024)', variant: 'Std' }], 'DEEPAL S07 ZZ').id).toBe('y')
    expect(pickVehicle(CARS, 'BYD Seal')).toBe(null)
    expect(pickVehicle(CARS, '')).toBe(null)
  })
  it('every figure is carried, 0% stays 0, overrides win', () => {
    const p = quotePrefill({ id: 'q', brand: 'DEEPAL', model: 'S07', variant: 'Pro', regFee: 0, discount: '20000', tradeIn: 300000, rate: 0, term: 48, downPayment: 1, programIds: ['p'], accessories: [{ id: 'f', name: 'ฟิล์ม', price: 5000 }, null, 'x'] }, { term: 60 })
    expect(p).toMatchObject({ fromQuote: 'q', interestedModel: 'DEEPAL S07 Pro', regFee: 0, discount: 20000, tradeIn: 300000, rate: 0, term: 60, programIds: ['p'], accessories: [{ id: 'f', price: 5000, free: false }] })
    expect(quotePrefill({}).rate).toBe(null)
  })
  it('accessories no longer in the catalogue become typed items', () => {
    expect(splitAccessories([{ id: 'f', name: 'ฟิล์ม', price: 1, free: true }, { id: 'zz', name: 'กล้อง', price: 900 }, { id: null, name: 'พรม', price: 500, free: true }], [{ id: 'f' }]))
      .toEqual({ modes: { f: 'free' }, custom: [{ name: 'กล้อง', price: 900, free: false }, { name: 'พรม', price: 500, free: true }] })
  })
  it('finds the newest open quote of the same person and model', () => {
    const Q = [{ id: '1', customerName: 'สมชาย ใจดี', phone: '081-234-5678', model: 'S07', status: 'sent', createdDate: '2026-12-01' }, { id: '2', customerName: 'สมชาย ใจดี', phone: '0812345678', model: 'S07', status: 'draft', createdDate: '2026-12-05' },
      { id: '3', customerName: 'สมชาย ใจดี', phone: '0812345678', model: 'S07', status: 'rejected', createdDate: '2026-12-09' }, { id: '4', customerName: 'สมชาย ใจดี', phone: '0812345678', model: 'L07', status: 'sent', createdDate: '2026-12-08' }, { id: '5', customerName: 'สมชาย ใจดี', phone: '0899999999', model: 'S07', status: 'sent', createdDate: '2026-12-10' }]
    const p = { customerName: 'สมชาย ใจดี', phone: '0812345678', interestedModel: 'DEEPAL S07' }
    expect(earlierQuote(p, Q).id).toBe('2')
    expect(earlierQuote({ ...p, interestedModel: '' }, Q).id).toBe('4')
    expect(earlierQuote(p, [{ ...Q[0], model: 'S07 (2024)' }]).id).toBe('1')
    expect(earlierQuote({ ...p, interestedModel: 'BYD Seal' }, Q)).toBe(null)
    expect(earlierQuote({ ...p, fromQuote: 'x' }, Q)).toBe(null)
    expect(earlierQuote({}, Q)).toBe(null)
    expect(earlierQuote(null, Q)).toBe(null)
  })
  it('new terms replace the old ones, the rest is kept; a draft is edited', () => {
    const q = { id: '2', status: 'draft', model: 'S07', discount: 10000, downPayment: 200000, term: 60, rate: 1.99, tradeIn: 5 }
    expect(reuseQuote(q, { discount: 30000 })).toMatchObject({ editId: '2', discount: 30000, downPayment: 200000, term: 60, rate: 1.99, tradeIn: 5 })
    expect(reuseQuote({ ...q, status: 'sent' }, { term: 72, rate: 0 })).toMatchObject({ discount: 10000, term: 72, rate: 0 })
    expect(reuseQuote(q, { customerId: 'c1', phone: '081' })).toMatchObject({ customerId: 'c1', phone: '081' })
    expect(reuseQuote({ ...q, status: 'sent' }).editId).toBeUndefined()
  })
})
