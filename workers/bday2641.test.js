import { describe, it, expect } from 'vitest'
import { buildMorningSections, birthdaysToday, MORNING_CUSTOMER_FIELDS } from './daily-report.js'

describe('v1.0.2641 09:00 วันเกิดลูกค้าวันนี้', () => {
  it('birthdaysToday matches month-day, ages, Feb 29 on non-leap', () => {
    const cs = [
      { id: 'a', birthDate: '1990-12-22' }, { id: 'b', birthDate: '1990-12-23' },
      { id: 'c', birthDate: '2000-02-29' }, { id: 'd', birthDate: '1990-12-22', deleted: true }, { id: 'e', birthDate: 'x' },
    ]
    expect(birthdaysToday(cs, '2026-12-22').map(c => [c.id, c.age])).toEqual([['a', 36]])
    expect(birthdaysToday(cs, '2027-02-28').map(c => c.id)).toEqual(['c'])
    expect(birthdaysToday(cs, '2028-02-28').map(c => c.id)).toEqual([])
    expect(MORNING_CUSTOMER_FIELDS).toContain('birthDate')
  })
  it('seller gets birthday line + focus', () => {
    const customers = [{ id: 'c1', firstName: 'มานี', lastName: 'ใจดี', assignedTo: 'วิภา', birthDate: '1990-12-22' }]
    const txt = JSON.stringify(buildMorningSections({ bookings: [], customers, followups: [], testDrives: [] }, { today: '2026-12-22' }))
    expect(txt).toContain('🎂 วันเกิดลูกค้าวันนี้: 1 ราย')
    expect(txt).toContain('มานี ใจดี (36 ปี)')
    expect(txt).toContain('อวยพรวันเกิด มานี ใจดี')
  })
})
