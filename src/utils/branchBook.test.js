import { describe, it, expect } from 'vitest'
import { branchRows, NO_BRANCH } from './branchBook.js'

const car = (id, companyId, date, x = {}) => ({ id, companyId, date, soldDate: date, bookingDate: '2026-12-01', delivered: true, salePrice: 1000000, custName: id, ...x })
const data = {
  companies: [{ id: 'a', name: 'บางบัวทอง' }, { id: 'b', name: 'รัตนาธิเบศร์' }],
  sales: [car('1', 'a', '2026-12-05'), car('2', 'a', '2026-11-05'), car('3', 'b', '2026-12-06'), car('4', 'b', '2026-12-07'), car('5', '', '2026-12-07'), car('6', 'a', '', { delivered: false })],
  jobs: [{ companyId: 'a', status: 'done', doneAt: '2026-12-03', labor: 500, parts: [] }], staff: [{ companyId: 'b' }, { companyId: 'b', status: 'resigned' }],
}
describe('เทียบสาขา', () => {
  it('นับเฉพาะช่วงที่เลือก แยกตามสาขาจริง', () => {
    const r = branchRows(data, '2026-12')
    expect(r.map(x => [x.name, x.sold])).toEqual([['รัตนาธิเบศร์', 2], ['บางบัวทอง', 1], [NO_BRANCH, 1]])
    expect(r[0]).toMatchObject({ staff: 1, perStaff: 2 }); expect(r[1]).toMatchObject({ service: 500, booked: 3, perStaff: null })
    expect(branchRows(data, '2026').find(x => x.id === 'a').sold).toBe(2)
  })
})
