import { it, expect } from 'vitest'
import { slotCheck, nextFree, techLoad, endTime } from './serviceSlots.js'
const A = (id, time, hours, tech, status = 'scheduled') => ({ id, date: '2026-12-30', time, hours, tech, status })
const list = [A('1', '09:00', 3, 'ก'), A('2', '10:00', 1, 'ข'), A('3', '09:00', 8, 'ก', 'cancelled')]
const want = o => ({ date: '2026-12-30', hours: 1, ...o })
it('งานยาวกันเวลาช่างไว้จนเสร็จ แต่ต่อคิวพอดีได้', () => {
  expect(slotCheck(list, want({ time: '10:30', tech: 'ก' })).clash.id).toBe('1')
  expect(slotCheck(list, want({ time: '12:00', tech: 'ก' })).clash).toBeNull()
  expect(slotCheck(list, want({ id: '1', time: '09:30', tech: 'ก' })).clash).toBeNull()
})
it('นับงานที่ทับกันพร้อมกันจริง ไม่ใช่รวมทุกงานในช่วง', () => {
  expect(slotCheck(list, want({ time: '10:00' }), 2)).toMatchObject({ full: true, peak: 2 })
  expect(slotCheck(list, want({ time: '11:00' }), 2)).toMatchObject({ full: false, peak: 1 })
  const row = [A('1', '09:00', 1), A('2', '10:00', 1)]
  expect(slotCheck(row, want({ time: '09:00', hours: 2 }), 2)).toMatchObject({ full: false, peak: 1 })
  expect(slotCheck(list, want({ time: '10:00' }), 0).full).toBe(false)
})
it('หาเวลาว่างถัดไป และไม่เลยเวลาเลิกงาน', () => {
  expect(nextFree(list, want({ time: '09:00', tech: 'ก' }), 2)).toBe('12:00')
  expect(nextFree(list, want({ time: '16:30', tech: 'ก' }), 2)).toBe('')
})
it('รวมชั่วโมงต่อช่าง และเวลาเสร็จ', () => {
  expect(techLoad([...list, A('4', '13:00', 0, '')], '2026-12-30')).toEqual([{ tech: 'ก', jobs: 1, hours: 3 }, { tech: 'ข', jobs: 1, hours: 1 }, { tech: '', jobs: 1, hours: 1 }])
  expect(endTime(list[0])).toBe('12:00')
})
