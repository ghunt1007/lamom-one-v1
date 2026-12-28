import { it, expect } from 'vitest'
import { leaseLeft } from './LeasingManagement.js'
it('เดือนที่เหลือของสัญญาเช่านับจากวันสิ้นสุด (v1.0.3280)', () => {
  const t = '2026-12-29'
  expect(leaseLeft({ term: 36, endDate: '2029-12-29' }, t)).toBe(36); expect(leaseLeft({ term: 36, endDate: '2027-02-01' }, t)).toBe(2)
  expect(leaseLeft({ term: 36, endDate: '2027-01-30' }, t)).toBe(2); expect(leaseLeft({ term: 12, endDate: '2026-01-01' }, t)).toBe(0); expect(leaseLeft({ term: 12 }, t)).toBe(12)
})
