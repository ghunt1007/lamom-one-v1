import { describe, it, expect } from 'vitest'
import { attrDate, commaNumber } from './dateInputs.js'
describe('attrDate (v1.0.2837)', () => {
  it('reads what the browser date input rejects', () => {
    expect(attrDate('date', '2026-12-01T20:00:00.000Z')).toBe('2026-12-02')
    expect(attrDate('date', '2026-12-01T09:30')).toBe('2026-12-01')
    expect(attrDate('date', '1/12/2569')).toBe('2026-12-01')
    expect(attrDate('date', '2026-12-01 10:00')).toBe('2026-12-01')
  })
  it('ignores the rest', () => {
    for (const v of ['', null, undefined, 'ภายในเดือน', '-', '2026-13-45Tx Z']) expect(attrDate('date', v)).toBe('')
    expect(attrDate('time', '2026-12-01T09:30')).toBe('')
  })
})
it('commaNumber', () => { expect(['1,000,000', '-2,500.50', '1000', '1,2', '', null, 'a,b'].map(commaNumber)).toEqual(['1000000', '-2500.50', '', '', '', '', '']) })
