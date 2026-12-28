import { describe, it, expect } from 'vitest'
import { loungeBoard, minsText } from './loungeBoard.js'
const now = new Date('2026-12-29T05:00:00Z') // 12:00 ไทย
const J = (id, status, lounge, x = {}) => ({ id, status, createdAt: '2026-12-29T02:00:00Z', lounge, ...x }), at = '2026-12-29T03:30:00Z'
describe('ลูกค้านั่งรอที่ศูนย์', () => {
  const b = loungeBoard([J('a', 'inprogress', { at, eta: '11:30' }), J('b', 'done', { at }), J('c', 'done', { at, called: at }), J('d', 'waiting_parts', { at: '2026-12-29T04:30:00Z', eta: '13:00' }), J('e', 'delivered', { at }), J('f', 'inprogress', { at: '2026-12-28T03:00:00Z' }), J('g', 'qc', { at, left: true }), J('h', 'waiting'), J('i', 'cancelled')], now)
  it('สถานะตามใบสั่งซ่อม ส่งมอบแล้วหรือข้ามวันหายจากจอเอง', () => { expect(b.list.map(x => x.j.id)).toEqual(['b', 'c', 'a', 'd']); expect(b.list.map(x => x.label)).toEqual(['พร้อมรับรถ', 'พร้อมรับรถ', 'กำลังซ่อม', 'รออะไหล่']) })
  it('นับรอ เลยเวลานัด และรอเรียก', () => { expect([b.waiting, b.call, b.late, b.avg]).toEqual([2, 1, 1, 60]); expect(loungeBoard([], now).avg).toBeNull(); expect(minsText(95)).toBe('1 ชม. 35 นาที') })
  it('ใบที่เลือกมานั่งรอได้', () => expect(b.pick.map(j => j.id).sort()).toEqual(['f', 'g', 'h']))
})
