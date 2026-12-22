import { describe, it, expect, vi, beforeEach } from 'vitest'
const upd = vi.fn(async () => {})
vi.mock('../core/db.js', () => ({ listAllDocs: vi.fn(async () => [{ id: 'v1', vin: 'AAA1', status: 'reserved' }, { id: 'v2', vin: 'BBB2', status: 'sold' }]), updateDocData: (...a) => upd(...a) }))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
import { vinOwner, releaseSwappedVin } from './bookingSync.js'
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
