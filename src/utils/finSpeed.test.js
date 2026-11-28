import { describe, it, expect } from 'vitest'
import { finApproveDays, finSlowNote } from './finSpeed.js'

describe('finApproveDays (v1.0.1580)', () => {
  const bk = [
    { financeCo: 'KTB', submitDate: '2026-11-01', approveDate: '2026-11-03' },
    { financeCo: 'ktb ', submitDate: '2026-11-05', approveDate: '2026-11-06' },
    { financeCo: 'KTB', submitDate: '2026-11-10', approveDate: '2026-11-13' },
    { financeCo: 'TTB', submitDate: '2026-11-10', approveDate: '2026-11-11' },
    { financeCo: 'KTB', submitDate: '2025-01-01', approveDate: '2025-01-30' },
  ]
  it('median per company, needs ≥3 cases in 6 months', () => {
    const s = finApproveDays(bk, '2026-11-28')
    expect(s.get('ktb')).toEqual({ days: 2, n: 3 })
    expect(s.has('ttb')).toBe(false)
  })
  it('note only when slower than usual', () => {
    const s = finApproveDays(bk, '2026-11-28')
    expect(finSlowNote(s, 'KTB', 5)).toBe('ปกติ ~2 วัน')
    expect(finSlowNote(s, 'KTB', 2)).toBe('')
    expect(finSlowNote(s, 'TTB', 9)).toBe('')
  })
})

import { buildMyDay, topPriorities } from './myDay.js'
describe('My Day ไฟแนนซ์รอนานกว่าปกติ (v1.0.1580)', () => {
  it('why shows usual days', () => {
    const past = [1, 2, 3].map(i => ({ id: 'p' + i, status: 'ส่งมอบแล้ว', financeCo: 'KL', submitDate: `2026-09-0${i}`, approveDate: `2026-09-0${i + 2}`, bookingDate: '2026-09-01' }))
    const d = buildMyDay({ bookings: [...past, { id: 'w', status: 'รอผลไฟแนนซ์', financeCo: 'KL', submitDate: '2026-10-20', bookingDate: '2026-10-19', custName: 'ก' }] }, { today: '2026-10-25' })
    expect(d.finance[0].usual).toBe('ปกติ ~2 วัน')
    expect(topPriorities(d).find(x => x.key === 'fin:w').why).toBe('รอผลมา 5 วันแล้ว (KL ปกติ ~2 วัน)')
  })
})
