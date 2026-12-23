import { describe, it, expect, vi, beforeEach } from 'vitest'
const upd = vi.fn(async () => {})
vi.mock('../core/db.js', () => ({ listAllDocs: vi.fn(async () => [{ id: 'v1', vin: 'AAA1', status: 'reserved' }, { id: 'v2', vin: 'BBB2', status: 'sold' }]), updateDocData: (...a) => upd(...a) }))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
import { vinOwner, releaseSwappedVin, onePerVin, syncStockForBookings } from './bookingSync.js'
beforeEach(() => upd.mockClear())
const list = [{ id: 'b1', vin: 'aaa1 ', status: 'จอง' }, { id: 'b2', vin: 'BBB2', status: 'ถอนจอง' }, { id: 'b3', vin: 'CCC3', status: 'จอง', deleted: true }]

describe('VIN on two bookings (v1.0.2769)', () => {
  it('vinOwner ignores self, withdrawn, deleted and blanks', () => {
    expect(vinOwner('AAA1', list, 'x').id).toBe('b1')
    expect(vinOwner('AAA1', list, 'b1')).toBe(null)
    expect(vinOwner('BBB2', list, 'x')).toBe(null)
    expect(vinOwner('CCC3', list, 'x')).toBe(null)
    expect(vinOwner('', [{ id: 'z', vin: '' }], 'x')).toBe(null)
  })
  it('frees the old car only when nobody else holds it and it is reserved', async () => {
    expect(await releaseSwappedVin('AAA1', 'NEW', list, 'b1')).toBe(true)
    expect(upd).toHaveBeenCalledWith('vehicles', 'v1', { status: 'available' })
    upd.mockClear()
    expect(await releaseSwappedVin('AAA1', 'NEW', list, 'other')).toBe(false)
    expect(await releaseSwappedVin('BBB2', 'NEW', list, 'b2')).toBe(false)
    expect(await releaseSwappedVin('AAA1', 'aaa1', list, 'b1')).toBe(false)
    expect(upd).not.toHaveBeenCalled()
  })
})

describe('one car, several bookings (v1.0.2770)', () => {
  const gone = { id: 'a', vin: 'AAA1', status: 'ถอนจอง' }, now = { id: 'b', vin: 'aaa1', status: 'จอง' }
  it('active beats withdrawn whatever the order; delivered beats all', () => {
    expect(onePerVin([now, gone])[0].id).toBe('b')
    expect(onePerVin([gone, now])[0].id).toBe('b')
    expect(onePerVin([now, { id: 'c', vin: 'AAA1', status: 'ส่งมอบแล้ว' }, gone])[0].id).toBe('c')
    expect(onePerVin([{ id: 'd', vin: '' }, { ...now, deleted: true }])).toEqual([])
  })
  it('withdrawing frees the car only when nobody else has it', async () => {
    const cars = () => [{ id: 'v1', vin: 'AAA1', status: 'reserved' }]
    expect(await syncStockForBookings([now, gone], cars())).toBe(0)
    expect(await syncStockForBookings([gone], cars(), [now, { ...gone, status: 'จอง' }])).toBe(0)
    expect(upd).not.toHaveBeenCalled()
    expect(await syncStockForBookings([gone], cars(), [{ ...gone, status: 'จอง' }])).toBe(1)
    expect(upd).toHaveBeenCalledWith('vehicles', 'v1', { status: 'available' })
  })
})
