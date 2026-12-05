import { describe, it, expect } from 'vitest'
import { todayAgenda } from './commandCenter.js'

describe('todayAgenda (v1.0.1807)', () => {
  it('collects today items sorted by time', () => {
    const t = '2026-12-06'
    const a = todayAgenda({
      bookings: [{ id: 'b1', bookingNo: 'BK1', custName: 'สมชาย ใจดี', model: 'S07', deliveryDate: t, deliveryTime: '14:00', status: 'รอส่งมอบ' }, { id: 'b2', deliveryDate: '2026-12-07' }],
      testDrives: [{ date: t, time: '10.30', customerName: 'เอ', model: 'L07' }, { date: t, status: 'cancelled' }],
      appointments: [{ date: t, custName: 'บี' }],
      serviceAppts: [{ date: t, time: '9:00', custName: 'ซี', plate: 'กข1234' }],
    }, t)
    expect(a.items.map(x => x.kind)).toEqual(['svc', 'td', 'dlv', 'show'])
    expect(a.items[0].time).toBe('09:00')
    expect(a.items[2].text).toBe('BK1 สมชาย · S07')
    expect(a.counts.find(c => c.kind === 'td').n).toBe(1)
  })
})
