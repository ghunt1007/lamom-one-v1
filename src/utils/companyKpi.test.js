import { describe, it, expect } from 'vitest'
import { ALL_KPIS, kpiPeriods, elapsed, kpiActuals, kpiTarget, kpiScore, avgOf, kpiText } from './companyKpi.js'

const T = '2026-12-10', k = x => ALL_KPIS.find(i => i.key === x)
const [month, prev] = kpiPeriods(T)
describe('ตัวชี้วัดของร้าน', () => {
  it('ช่วงเวลา', () => {
    expect([month.from, month.to, prev.from, prev.to]).toEqual(['2026-12-01', '2026-12-31', '2026-11-01', '2026-11-30'])
    expect(kpiPeriods('2027-01-05')[1]).toMatchObject({ from: '2026-12-01', year: 2026 })
    expect(kpiPeriods('2027-02-05').filter(p => p.id[0] === 'q')).toHaveLength(1)
    expect(elapsed(month, T)).toBeCloseTo(10 / 31)
    expect(elapsed(prev, T)).toBe(1)
  })
  it('ผลจริงจากข้อมูลที่มี · ไม่มีข้อมูล = ว่าง ไม่ใช่ 0%', () => {
    const a = kpiActuals({
      bookings: [{ id: '1', bookingDate: '2026-12-02', status: 'ถอนจอง' }, { id: '2', bookingDate: '2026-12-03', status: 'ยอดจองคงค้าง' }, { id: '3', bookingDate: '2026-11-03', status: 'ถอนจอง' }],
      customers: [{ createdAt: '2026-12-02T05:00:00Z', stage: 'booking', source: 'facebook' }, { createdAt: '2026-12-02T05:00:00Z', stage: 'lead' }],
      attendance: [{ date: '2026-12-02', status: 'present' }, { date: '2026-12-02', status: 'late' }, { date: '2026-12-02', status: 'leave' }],
      debts: [{ amount: 100, dueDate: '2026-12-01', status: 'current' }, { amount: 50, dueDate: '2027-12-01', status: 'current' }],
    }, month, T)
    expect(a).toMatchObject({ units: 0, cancelRate: 50, newLeads: 2, leadConv: 50, srcKnown: 50, onTime: 50, overdue: 100, svcDays: null, score: null })
    expect(kpiActuals({}, month, T)).toMatchObject({ cancelRate: null, onTime: null, margin: null })
  })
  it('ไม่ตั้งเป้า = ไม่มีคะแนน · ยอดสะสมเทียบถึงวันนี้ · ยิ่งน้อยยิ่งดี', () => {
    expect(kpiTarget(k('newLeads'), month, {}, T)).toBe(null)
    const t = kpiTarget(k('newLeads'), month, { own: { newLeads: 31 } }, T)
    expect(t).toEqual({ full: 31, now: 10 })
    expect(kpiScore(k('newLeads'), 10, t)).toBe(100)
    expect(kpiScore(k('cancelRate'), 20, { now: 10 })).toBe(50)
    expect(kpiScore(k('cancelRate'), 5, { now: 10 })).toBe(100)
    expect(kpiScore(k('margin'), null, { now: 10 })).toBe(null)
    expect(avgOf([200, 50, null])).toBe(75)
    expect(avgOf([null])).toBe(null)
    expect([kpiText(k('revenue'), 1234.4), kpiText(k('margin'), null), kpiText(k('score'), 4.25)]).toEqual(['฿1,234', '—', '4.3 จาก 5'])
  })
})
