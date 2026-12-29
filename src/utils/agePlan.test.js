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
import { modelOf } from './carLabel.js'
it('รวมยอดรุ่นเดียวกันที่เขียนต่างกัน', () => {
  const k = new Set([{ brand: 'Deepal', model: 'S07 (2026)' }, { brand: 'DEEPAL', model: 'DEEPAL S07' }, { model: 'Deepal S07' }].map(modelOf))
  expect([...k]).toEqual(['DEEPAL S07']); expect(modelOf({ brand: 'MG', model: 'MG4 (MY2026)' })).toBe('MG MG4'); expect(modelOf({})).toBe('')
})
import { idleParts } from './partsPlan.js'
it('อะไหล่นิ่งเกิน 180 วัน ไม่นับการนับสต็อกเป็นความเคลื่อนไหว', () => {
  const T = '2026-12-29', p = { qty: 2, unitCost: 100, createdAt: '2026-01-01' }
  expect(idleParts([{ id: 'a', ...p }, { id: 'b', ...p, lastUsed: '2026-12-01' }, { id: 'c', ...p, unitCost: 900, log: [{ why: 'นับสต็อกจริง', at: '2026-12-20' }] }, { id: 'd', ...p, qty: 0 }, { id: 'e', qty: 1 }], T).map(x => x.id)).toEqual(['c', 'a'])
})
import { finName } from './bookingQuestions.js'
it('ชื่อไฟแนนซ์ที่เขียนต่างกันรวมเป็นแถวเดียว', () => {
  expect(['BAY', 'ธนาคารกรุงศรี (Krungsri Auto)', 'BAY Auto'].map(finName)).toEqual(['กรุงศรี', 'กรุงศรี', 'กรุงศรี'])
  expect(['KBANK', 'KBank Leasing', 'TTB', 'ttb (ธนชาต)', 'ORIX', '', 'ซื้อสด'].map(finName)).toEqual(['กสิกร', 'กสิกร', 'ทีทีบี', 'ทีทีบี', 'ORIX', '', 'ซื้อสด'])
})
import { normSource, sourceName } from './sourcePerformance.js'
it('ช่องทางเดียวกันที่พิมพ์ต่างกันนับรวมกัน คำที่ไม่รู้จักคงไว้', () => {
  expect(['Facebook', 'เพจ', 'fb'].map(sourceName)).toEqual(['Facebook', 'Facebook', 'Facebook'])
  expect(['Walk In', 'walkin', 'หน้าร้าน', 'LINE OA', 'Sale Team', ''].map(normSource)).toEqual(['walk-in', 'walk-in', 'walk-in', 'line', 'sale team', 'other'])
  expect(sourceName('Sale Team')).toBe('Sale Team'); expect(sourceName('')).toBe('ไม่ระบุ')
})
