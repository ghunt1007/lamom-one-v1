import { describe, it, expect } from 'vitest'
import { monthlyFilings } from './TaxReport.js'

describe('TaxReport monthlyFilings', () => {
  it('makes 4 filings per period with the right due dates', () => {
    const f = monthlyFilings(['2026-12'])
    expect(f.map(x => x.type)).toEqual(['pp30', 'pnd1', 'pnd3', 'pnd53'])
    expect(f.find(x => x.type === 'pp30').dueDate).toBe('2027-01-15')
    expect(f.find(x => x.type === 'pnd1').dueDate).toBe('2027-01-07')
    expect(f.every(x => x.status === 'pending' && x.id.endsWith('-2026-12'))).toBe(true)
  })
  it('gives each period its own ids', () => {
    const ids = monthlyFilings(['2026-10', '2026-11']).map(x => x.id)
    expect(new Set(ids).size).toBe(8)
  })
})

import { yearlyFilings } from './TaxReport.js'
describe('v1.0.2448 yearly filings', () => {
  it('Jan–Feb shows last year ภงด.1ก due end of Feb (leap year aware)', () => {
    expect(yearlyFilings('2027-01-05')).toEqual([expect.objectContaining({ id: 'auto-pnd1a-2026', type: 'pnd1a', period: '2026', dueDate: '2027-02-28' })])
    expect(yearlyFilings('2028-02-10')[0].dueDate).toBe('2028-02-29')
    expect(yearlyFilings('2027-03-01')).toEqual([])
  })
})
