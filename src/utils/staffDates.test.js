import { describe, it, expect } from 'vitest'
import { staffDates, staffDateText } from './staffDates.js'

describe('staffDates', () => {
  it('birthdays and work anniversaries within 7 days, next year wrap', () => {
    const r = staffDates([
      { id: 'a', firstName: 'เอ', birthDate: '1990-12-25', startDate: '2025-12-27' },
      { id: 'b', firstName: 'บี', nickname: 'บี๋', startDate: '2020-01-01' },
      { id: 'c', firstName: 'ซี', startDate: '2026-12-26' },
      { id: 'd', firstName: 'ดี', birthDate: '1990-12-26', status: 'inactive' },
    ], '2026-12-25')
    expect(r.map(x => [x.id, x.kind, x.days, x.years])).toEqual([['a', 'birthday', 0, 36], ['a', 'work', 2, 1], ['b', 'work', 7, 7]])
    expect(staffDateText(r[0])).toBe('🎂 เอ วันเกิด วันนี้')
    expect(staffDateText(r[1])).toContain('ได้สิทธิ์ลาพักร้อนแล้ว')
    expect(staffDateText(r[2])).toBe('🎉 บี (บี๋) ทำงานครบ 7 ปี 01/01')
  })
})
