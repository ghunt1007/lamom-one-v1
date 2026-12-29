import { it, expect } from 'vitest'
import { needsNote, repairText, similarFixes } from './repairNotes.js'
import { jobToHistory } from './serviceHistoryRows.js'
const J = (id, desc, x = {}) => ({ id, brand: 'DEEPAL', model: 'S07', type: 'repair', desc, ...x })
it('หางานรุ่นเดียวกันที่อาการคล้ายและจดวิธีแก้ไว้เท่านั้น', () => {
  const past = [J('a', 'แอร์ไม่เย็น มีเสียงดัง', { cause: 'น้ำยารั่ว', fix: 'เปลี่ยนท่อ' }), J('b', 'เปลี่ยนยาง', { fix: 'เปลี่ยน 4 เส้น' }), J('c', 'แอร์ไม่เย็น'), J('d', 'แอร์ไม่เย็น', { model: 'S05', fix: 'x' })]
  expect(similarFixes(J('n', 'ลูกค้าแจ้งว่าแอร์ไม่เย็นตอนจอด'), past).map(x => x.id)).toEqual(['a'])
  expect(similarFixes(J('n', ''), past)).toEqual([])
})
it('เช็กระยะไม่ถามสาเหตุ', () => { expect(needsNote({ type: 'service' })).toBe(false); expect(needsNote({ type: 'repair' })).toBe(true); expect(needsNote({ type: 'repair', fix: 'x' })).toBe(false) })
it('ต่อไปที่ประวัติรถ', () => expect(jobToHistory({ id: '1', cause: 'น้ำยารั่ว', fix: 'เปลี่ยนท่อ' }).notes).toBe(repairText({ cause: 'น้ำยารั่ว', fix: 'เปลี่ยนท่อ' })))
