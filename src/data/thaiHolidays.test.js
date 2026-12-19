import { describe, it, expect } from 'vitest'
import { THAI_HOLIDAYS, missingHolidays, holidayOn } from './thaiHolidays.js'

describe('thaiHolidays', () => {
  it('2570 list: 18 bank holidays + 5 real dates behind substitutes, all in 2027, sorted, unique', () => {
    const d = THAI_HOLIDAYS[2027].days
    expect(d.filter(x => x[2]).length).toBe(5)
    expect(d.length).toBe(23)
    expect(d.every(x => /^2027-\d\d-\d\d$/.test(x[0]))).toBe(true)
    expect(new Set(d.map(x => x[0])).size).toBe(d.length)
    expect([...d.map(x => x[0])]).toEqual([...d.map(x => x[0])].sort())
    // วันชดเชยต้องเป็นวันจันทร์
    for (const [date, , sub] of d) if (sub) expect(new Date(date + 'T00:00:00Z').getUTCDay()).toBe(1)
  })
  it('missing skips dates already entered (deleted ones count as missing)', () => {
    const m = missingHolidays(2027, [{ date: '2027-01-01' }, { date: '2027-04-13', deleted: true }])
    expect(m.find(x => x.date === '2027-01-01')).toBeUndefined()
    expect(m.find(x => x.date === '2027-04-13')).toBeTruthy()
    expect(missingHolidays(1999, [])).toEqual([])
  })
  it('holidayOn', () => {
    expect(holidayOn('2027-01-01T10:00', [{ date: '2027-01-01', name: 'ปีใหม่' }]).name).toBe('ปีใหม่')
    expect(holidayOn('2027-01-02', [{ date: '2027-01-01' }])).toBeNull()
  })
})
