import { it, expect } from 'vitest'
import { planState, promoNote } from './agePlan.js'
it('รถค้างเกิน 60 วันต้องมีแผน และเตือนเมื่อถึงวันกลับมาดู', () => {
  const T = '2026-12-29', v = { arrivedAt: '2026-09-01', status: 'available' }
  expect(planState(v, T)).toBe('none')
  expect(planState({ ...v, agePlan: { act: 'hold', review: '2027-01-10' } }, T)).toBe('ok')
  expect(planState({ ...v, agePlan: { act: 'hold', review: T } }, T)).toBe('due')
  expect(planState({ ...v, status: 'reserved' }, T)).toBe('')
  expect(planState({ ...v, arrivedAt: '2026-12-01' }, T)).toBe(''); expect(planState({ ...v, arrivedAt: '' }, T)).toBe('')
  expect(promoNote({ promoDisc: 20000 })).toContain('20,000'); expect(promoNote({ promoDisc: 20000, status: 'reserved' })).toBe(''); expect(promoNote({})).toBe('')
})
import { modelKey } from './orderNeeds.js'
it('S07 (2026) ในฐานข้อมูลรุ่น กับ S07 ในสต็อก คือรุ่นเดียวกัน', () => {
  expect(modelKey({ brand: 'Deepal', model: 'S07 (2026)' })).toBe(modelKey({ brand: 'DEEPAL', model: 'S07' }))
  expect(modelKey({ model: 'MG4 (MY2026)' })).toBe('mg4'); expect(modelKey({ model: 'S05' })).not.toBe('s07')
})
