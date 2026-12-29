import { it, expect } from 'vitest'
import { contractEnd, contractDecide } from './contractDates.js'
it('ตัวอย่าง 90 วันก่อน 30/06', () => expect(contractDecide({ endDate: '2027-06-30', noticeDays: 90 }, '2026-12-29')).toBe('2027-04-01'))
it('ไม่ต่อเอง เลยแล้วก็เลย', () => { expect(contractEnd({ endDate: '2026-01-31' }, '2026-12-29')).toBe('2026-01-31'); expect(contractDecide({ endDate: '2026-01-31', noticeDays: 30 }, '2026-12-29')).toBe('2026-01-01') })
it('ต่อเอง: รอบปัจจุบันและวันแจ้งรอบถัดไป', () => {
  expect(contractEnd({ endDate: '2024-12-31', renewMonths: '12' }, '2026-12-29')).toBe('2026-12-31')
  expect(contractDecide({ endDate: '2024-12-31', renewMonths: '12', noticeDays: 30 }, '2026-12-29')).toBe('2027-12-01')
  expect(contractEnd({ endDate: '2026-01-31', renewMonths: 1 }, '2026-02-10')).toBe('2026-02-28'); expect(contractEnd({ endDate: '2026-01-31', renewMonths: 1 }, '2026-03-10')).toBe('2026-03-31')
})
it('ไม่มีวันหมด', () => expect(contractDecide({}, '2026-12-29')).toBe(''))
