import { describe, it, expect } from 'vitest'
import { visitStats, showStats, bookedAfter } from './visitFacts.js'

const w = (id, d, x = {}) => ({ id, visitTime: d + 'T04:00:00Z', staff: 'วิภา', phone: '', outcome: 'leave', ...x })
describe('คนเดินเข้ากับการจองจริง', () => {
  const walk = [w(1, '2026-12-02', { phone: '081-111-1111', outcome: 'test_drive' }), w(2, '2026-12-09', { phone: '0811111111', outcome: 'quotation' }), w(3, '2026-12-05', { staff: 'ดนัย', customerId: 'c9' }), w(4, '2026-12-06', {}), w(5, '2026-11-30', { phone: '0822222222' })]
  const book = [{ phone: '0811111111', bookingDate: '2026-12-10' }, { customerId: 'c9', bookingDate: '2026-12-01' }]
  it('นับเป็นคน เทียบใบจองหลังวันเดินเข้า', () => {
    const s = visitStats(walk, book, '2026-12')
    expect(s).toMatchObject({ people: 3, visits: 4, again: 1, td: 1, quote: 1, booked: 1, rate: 33, noPhone: 1 })
    expect(s.staff.map(x => [x.name, x.people, x.booked, x.rate])).toEqual([['วิภา', 2, 1, 50], ['ดนัย', 1, 0, 0]])
    expect(s.hours[11]).toBe(4)
    expect(visitStats(walk, null, '2026-12')).toMatchObject({ people: 3, booked: null, rate: null })
    expect(bookedAfter(w(9, '2026-12-01', { outcome: 'book' }), [])).toBe('2026-12-01')
  })
  it('มาตามนัด', () => {
    const a = (status, date = '2026-12-10', salesperson = 'วิภา') => ({ status, date, salesperson })
    expect(showStats([a('done'), a('arrived'), a('noshow'), a('scheduled'), a('cancelled'), a('confirmed', '2026-12-30')], '2026-12', '2026-12-29')).toMatchObject({ came: 2, miss: 1, rate: 67, open: 1, staff: [{ name: 'วิภา', rate: 67 }] })
    expect(showStats([], '2026-12', '2026-12-29').rate).toBe(null)
  })
})
