import { describe, it, expect } from 'vitest'
import { serviceKpi, trend } from './serviceKpi.js'
describe('ตัวเลขศูนย์บริการ', () => {
  const j = (created, done, labor) => ({ status: 'delivered', createdAt: created, doneAt: done, labor })
  it('เทียบช่วงวันเดียวกันของเดือนก่อน', () => {
    const jobs = [j('2026-12-01', '2026-12-04', 1000), j('2026-12-10', '2026-12-10', 3000), j('2026-11-01', '2026-11-02', 1000), j('2026-11-20', '2026-11-25', 9000)]
    const est = [{ grand: 5000, createdAt: '2026-12-02', jobNo: 'J' }, { grand: 7000, createdAt: '2026-12-03' }, { grand: 0, createdAt: '2026-12-03' }]
    const k = serviceKpi(jobs, est, '2026-12-15')
    expect(k.now).toMatchObject({ n: 2, revenue: 4000, bill: 2000, days: 1.5, est: 2, win: 50, open: 7000 })
    expect(k.prev).toMatchObject({ n: 1, revenue: 1000, bill: 1000, days: 1, est: 0, win: null })
    expect(serviceKpi(jobs, null, '2026-12-15').now).toMatchObject({ est: null, win: null, open: null })
  })
  it('ลูกศร', () => {
    expect(trend(2000, 1000)).toEqual({ text: '▲ 100%', good: true }); expect(trend(2, 1, false).good).toBe(false); expect(trend(1, null)).toBe(null); expect(trend(5, 0)).toBe(null)
  })
})
