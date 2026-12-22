import { describe, it, expect } from 'vitest'
import { quoteEditable, pickVehicle, quotePrefill, splitAccessories } from './quoteCopy.js'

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
})
