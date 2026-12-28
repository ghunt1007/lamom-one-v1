import { describe, it, expect } from 'vitest'
import { bayBoard, bayNames } from './bayBoard.js'
const jobs = [{ id: '1', status: 'inprogress', bay: 'A' }, { id: '2', status: 'checkin', bay: 'A', createdAt: '2' }, { id: '3', status: 'waiting', createdAt: '1' }, { id: '4', status: 'done', bay: 'B' }, { id: '5', status: 'qc', bay: 'เสริม' }]
describe('ช่องซ่อมจากใบงานจริง', () => {
  const b = bayBoard([{ id: 'A' }, { id: 'B' }, { id: 'C', job: 'เปลี่ยนยาง', car: 'x' }], jobs)
  it('ช่องที่มีรถซ่อมอยู่ไม่ว่าง งานเสร็จแล้วช่องว่าง', () => { expect(b.bays.find(x => x.id === 'A').jobs).toHaveLength(1); expect(b.free.map(x => x.id)).toEqual(['B']) })
  it('คิวเรียงตามที่มาก่อน และช่องที่ไม่ได้ตั้งไว้แต่มีรถก็เห็น', () => { expect(b.queue.map(j => j.id)).toEqual(['3', '2']); expect(b.bays.map(x => x.id)).toContain('เสริม') })
  it('งานที่พิมพ์ไว้แบบเดิมยังเห็น', () => expect(b.bays.find(x => x.id === 'C').old.job).toBe('เปลี่ยนยาง'))
  it('ยังไม่ตั้งช่อง ใช้ชุดเดียวกับใบงาน', () => expect(bayNames([])).toHaveLength(6))
})
