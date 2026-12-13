import { describe, it, expect } from 'vitest'
import { renewalStatus, daysToExpiry, renewalNoticeText } from './insuranceRenewal.js'

const T = '2026-11-25'
describe('renewalStatus', () => {
  it('derives status from the expiry date, not the saved value', () => {
    expect(renewalStatus({ status: 'renewed', expiryDate: '2026-12-10' }, T)).toBe('upcoming')
    expect(renewalStatus({ status: 'renewed', expiryDate: '2026-11-01' }, T)).toBe('expired')
    expect(renewalStatus({ status: 'upcoming', expiryDate: '2027-11-25' }, T)).toBe('renewed')
    expect(renewalStatus({ status: 'cancelled', expiryDate: '2026-11-01' }, T)).toBe('cancelled')
    expect(renewalStatus({ status: 'renewed' }, T)).toBe('renewed')
  })
  it('counts whole days', () => {
    expect(daysToExpiry('2026-11-26', T)).toBe(1)
    expect(daysToExpiry('', T)).toBe(null)
  })
})

describe('renewalNoticeText', () => {
  it('uses DD/MM/BE and the first name', () => {
    const t = renewalNoticeText({ customerName: 'คุณสมชาย ใจดี', type: 'class1', vehicleModel: 'S07', vehiclePlate: 'กข 1234', expiryDate: '2026-12-10' }, T)
    expect(t).toContain('สวัสดีครับคุณสมชาย ประกันชั้น 1 ของรถ S07 กข 1234 จะหมดอายุวันที่ 10/12/2569 (อีก 15 วัน)')
    expect(renewalNoticeText({ customerName: 'ลูกค้า', expiryDate: '2026-11-01' }, T)).toContain('หมดอายุแล้วเมื่อ 01/11/2569')
  })
})

import { insCallQueue } from './insuranceRenewal.js'
describe('insCallQueue (v1.0.2232)', () => {
  const today = '2026-12-13'
  const ps = [
    { id: 'a', customerName: 'ก', phone: '0811111111', expiryDate: '2027-01-10', premium: 18000, insurer: 'วิริยะ' },
    { id: 'b', customerName: 'ข', phone: '0822222222', expiryDate: '2026-12-01' },
    { id: 'c', customerName: 'ค', phone: '0833333333', expiryDate: '2026-12-20' },
    { id: 'd', customerName: 'ง', phone: '', expiryDate: '2026-12-20' },
    { id: 'e', customerName: 'จ', phone: '0855555555', expiryDate: '2027-06-01' },
    { id: 'f', customerName: 'ฉ', phone: '0866666666', expiryDate: '2026-12-10' },
    { id: 'g', customerName: 'ช', phone: '0877777777', expiryDate: '2026-12-20', status: 'cancelled' },
    { id: 'h', customerName: 'ซ', phone: '0888888888', expiryDate: '2026-08-01' },
  ]
  it('expired first (most recent first), then soonest upcoming', () => {
    expect(insCallQueue(ps, today).map(e => e.c.id)).toEqual(['f', 'b', 'c', 'a'])
  })
  it('why + notes', () => {
    const q = insCallQueue(ps, today)
    expect(q[0].why).toBe('❗ ประกันหมดแล้ว 3 วัน')
    expect(q[2].why).toBe('⏳ อีก 7 วันประกันหมด')
    expect(q[3].c.notes).toContain('วิริยะ')
  })
})

import { insMorningLine } from './insuranceRenewal.js'
describe('insMorningLine (v1.0.2237)', () => {
  it('counts expired ≤60d and upcoming ≤30d + link', () => {
    const ps = [{ expiryDate: '2026-12-01' }, { expiryDate: '2026-12-20' }, { expiryDate: '2027-02-20' }, { expiryDate: '2026-12-20', status: 'cancelled' }, { expiryDate: '2026-01-01' }]
    expect(insMorningLine(ps, '2026-12-13')).toBe('🛡 ประกันใกล้หมด/หมดยังไม่ต่อ 2 ราย (หมดแล้ว 1) — โทรชวนต่อประกัน')
    expect(insMorningLine(ps, '2026-12-13', { appUrl: 'https://a.b/' }).split('\n')[1]).toBe('📞 โทรตามทีละคน: https://a.b/insurance/renewal?callq=1')
    expect(insMorningLine([], '2026-12-13')).toBe('')
  })
})
