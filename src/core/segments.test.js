import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('./db.js', () => ({ listDocs: vi.fn(), readDoc: vi.fn(async () => null) }))

import { listDocs } from './db.js'
import { getSegmentMembers, reachableMembers, getSegmentCount } from './segments.js'

function daysAgoIso(n) {
  return new Date(Date.now() - n * 86400000).toISOString()
}

describe('reachableMembers', () => {
  const members = [
    { id: 'a', phone: '0812345678', email: '', lineId: '' },
    { id: 'b', phone: '', email: 'x@y.com', lineId: '@line' },
    { id: 'c', phone: '', email: '', lineId: '' },
  ]

  it('keeps only members with a phone number for the sms channel', () => {
    expect(reachableMembers(members, 'sms').map(m => m.id)).toEqual(['a'])
  })

  it('keeps only members with an email address for the email channel', () => {
    expect(reachableMembers(members, 'email').map(m => m.id)).toEqual(['b'])
  })

  it('returns every member unchanged for the line channel (broadcast API, no per-contact filter)', () => {
    expect(reachableMembers(members, 'line')).toEqual(members)
  })

  it('returns an empty list for the push channel (no push token storage exists yet)', () => {
    expect(reachableMembers(members, 'push')).toEqual([])
  })

  it('returns every member unchanged for an unrecognized channel', () => {
    expect(reachableMembers(members, 'carrier_pigeon')).toEqual(members)
  })
})

describe('getSegmentMembers', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('returns every non-deleted customer for target "all"', async () => {
    listDocs.mockResolvedValue([
      { id: '1', firstName: 'A', lastName: 'One', stage: 'lead' },
      { id: '2', firstName: 'B', lastName: 'Two', stage: 'delivered', deleted: true },
    ])
    const members = await getSegmentMembers('all')
    expect(members.map(m => m.id)).toEqual(['1'])
    expect(members[0].name).toBe('A One')
  })

  it('keeps only booking/delivered customers for target "active"', async () => {
    listDocs.mockResolvedValue([
      { id: '1', stage: 'lead' },
      { id: '2', stage: 'booking' },
      { id: '3', stage: 'delivered' },
    ])
    const members = await getSegmentMembers('active')
    expect(members.map(m => m.id).sort()).toEqual(['2', '3'])
  })

  it('keeps only lead/prospect customers idle 90+ days for target "at_risk"', async () => {
    listDocs.mockResolvedValue([
      { id: 'stale-lead', stage: 'lead', updatedAt: daysAgoIso(100) },
      { id: 'fresh-lead', stage: 'lead', updatedAt: daysAgoIso(10) },
      { id: 'stale-booking', stage: 'booking', updatedAt: daysAgoIso(200) }, // wrong stage, excluded
    ])
    const members = await getSegmentMembers('at_risk')
    expect(members.map(m => m.id)).toEqual(['stale-lead'])
  })

  it('expiring_warranty ใช้ข้อมูลรับประกันจริง: เหลือ 0–60 วัน ไม่รวมของแต่ง/ยกเลิก', async () => {
    const day = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
    listDocs.mockImplementation(async c => c === 'vehicle_warranties' ? [
      { id: 'v1', customerName: 'สมชาย', phone: '0811111111', endDate: day(30) },
      { id: 'v2', customerName: 'ไกล', phone: '0822222222', endDate: day(200) },
      { id: 'v3', customerName: 'ฟิล์ม', type: 'gear', endDate: day(30) }, { id: 'v4', status: 'void', endDate: day(30) },
    ] : [])
    expect(await getSegmentMembers('expiring_warranty')).toEqual([{ id: 'v1', name: 'สมชาย', phone: '0811111111', lineId: '', email: '' }])
  })

  it('falls back to an empty list if the underlying fetch throws', async () => {
    listDocs.mockRejectedValue(new Error('firestore down'))
    expect(await getSegmentMembers('all')).toEqual([])
  })
})

describe('getSegmentCount', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('counts only members reachable on the given channel', async () => {
    listDocs.mockResolvedValue([
      { id: '1', firstName: 'A', phone: '0811111111' },
      { id: '2', firstName: 'B', phone: '' },
    ])
    expect(await getSegmentCount('all', 'sms')).toBe(1)
  })
})

describe('PDPA marketingConsent (v1.0.1285)', () => {
  it('blanks phone, email and LINE id for customers who said no', async () => {
    listDocs.mockResolvedValue([{ id: 'n', firstName: 'A', phone: '0812345678', email: 'a@b.c', lineUserId: 'U1', marketingConsent: 'no' }, { id: 'y', phone: '0899999999', lineUserId: 'U2' }])
    const m = await getSegmentMembers('all')
    expect(m.find(x => x.id === 'n')).toMatchObject({ phone: '', email: '', lineUserId: '' })
    expect(m.find(x => x.id === 'y')).toMatchObject({ phone: '0899999999', lineUserId: 'U2' })
  })
})

describe('opt-out and duplicates (v1.0.1376)', () => {
  beforeEach(() => { vi.clearAllMocks() })

  it('sends one SMS per phone number even when several customer docs share it', () => {
    const m = [{ id: 'a', phone: '081-234-5678' }, { id: 'b', phone: '0812345678' }, { id: 'c', phone: '+66812345678' }, { id: 'd', phone: '0899999999' }]
    expect(reachableMembers(m, 'sms').map(x => x.id)).toEqual(['a', 'd'])
  })

  it('sends one email per address, ignoring case', () => {
    const m = [{ id: 'a', email: 'A@x.com' }, { id: 'b', email: 'a@x.com ' }, { id: 'c', email: '' }]
    expect(reachableMembers(m, 'email').map(x => x.id)).toEqual(['a'])
  })

  it('blocks every doc using a phone that any doc opted out on', async () => {
    listDocs.mockResolvedValue([
      { id: '1', phone: '0811111111', email: 'p@x.com', lineUserId: 'U' + '1'.repeat(32), stage: 'lead' },
      { id: '2', phone: '081-111-1111', marketingConsent: 'no', stage: 'lead' },
      { id: '3', phone: '0822222222', stage: 'lead' },
    ])
    const members = await getSegmentMembers('all')
    const one = members.find(m => m.id === '1')
    expect(one.phone).toBe('')
    expect(one.email).toBe('')
    expect(one.lineUserId).toBe('')
    expect(members.find(m => m.id === '3').phone).toBe('0822222222')
  })

  it('drops opted-out owners from the warranty segment', async () => {
    listDocs.mockImplementation(async col => col === 'customers'
      ? [{ id: 'c', phone: '0811111111', marketingConsent: 'no' }]
      : col === 'vehicle_warranties' ? ['0811111111', '0822222222'].map((phone, i) => ({ id: 'v' + (i + 1), customerName: 'A', phone, endDate: new Date(Date.now() + 20 * 864e5).toISOString().slice(0, 10) })) : [])
    const members = await getSegmentMembers('expiring_warranty')
    expect(reachableMembers(members, 'sms').map(m => m.id)).toEqual(['v2'])
  })
})
