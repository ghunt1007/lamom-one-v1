import { it, expect } from 'vitest'
import { nextDue, nextTask, parseSteps, loadByPerson } from './repeatTask.js'
it('รอบถัดไปตามปฏิทิน', () => {
  expect(nextDue('2026-12-31', 'daily')).toBe('2027-01-01')
  expect(nextDue('2027-01-31', 'monthly', { day: 31 })).toBe('2027-02-28')
  expect(nextDue('2027-02-28', 'monthly', { day: 31 })).toBe('2027-03-31')
  expect(nextDue('2027-02-28', 'monthend')).toBe('2027-03-31')
  expect(nextDue('2026-11-30', 'quarterly')).toBe('2027-02-28')
  expect(nextDue('2028-02-29', 'yearly', { day: 29 })).toBe('2029-02-28')
  expect(nextDue('', 'daily')).toBe(''); expect(nextDue('2027-01-01', '')).toBe('')
})
it('รายวันและรายสัปดาห์ที่ค้างหลายรอบข้ามมารอบที่ยังไม่ผ่าน รายเดือนไม่ข้าม', () => {
  expect(nextDue('2026-12-01', 'weekly', { today: '2026-12-29' })).toBe('2026-12-29')
  expect(nextDue('2026-12-01', 'daily', { today: '2026-12-29' })).toBe('2026-12-29')
  expect(nextDue('2026-12-29', 'daily', { today: '2026-12-29' })).toBe('2026-12-30')
  expect(nextDue('2026-09-07', 'monthly', { today: '2026-12-29' })).toBe('2026-10-07')
})
it('งานรอบใหม่ล้างติ๊ก และไม่สร้างซ้ำ', () => {
  const t = { title: 'ยื่น ภ.พ.30', dueDate: '2027-01-15', repeat: 'monthly', status: 'done', steps: [{ t: 'ก', done: true }], department: 'finance' }
  expect(nextTask(t, '2027-01-10')).toMatchObject({ dueDate: '2027-02-15', status: 'todo', repeatDay: 15, steps: [{ t: 'ก', done: false }] })
  expect(nextTask({ ...t, _nextMade: true }, '2027-01-10')).toBeNull()
  expect(nextTask({ ...t, repeat: '' }, '2027-01-10')).toBeNull()
})
it('รายการย่อยและงานค้างรายคน', () => {
  expect(parseSteps('- ก\n\nข\nก', [{ t: 'ข', done: true }])).toEqual([{ t: 'ก', done: false }, { t: 'ข', done: true }])
  expect(loadByPerson([{ assignedTo: 'เอ', dueDate: '2026-12-01' }, { assignedTo: 'บี' }, { assignedTo: 'บี' }, { status: 'done', assignedTo: 'บี' }, {}, {}, {}], '2026-12-29')).toEqual([{ name: 'บี', n: 2, late: 0 }, { name: 'เอ', n: 1, late: 1 }, { name: '', n: 3, late: 0 }])
})
