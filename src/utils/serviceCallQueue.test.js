import { describe, it, expect } from 'vitest'
import { serviceCallQueue, serviceDueWhy } from './serviceCallQueue.js'

describe('serviceCallQueue (v1.0.2227)', () => {
  const today = '2026-12-13'
  const rows = [
    { id: 'a', customer: 'ก', phone: '0811111111', dueDate: '2026-12-15' },
    { id: 'b', customer: 'ข', phone: '0822222222', dueDate: '2026-12-10' },
    { id: 'c', customer: 'ค', phone: '0833333333', dueDate: '2026-12-13', booked: true },
    { id: 'd', customer: 'ง', phone: '', dueDate: '2026-12-13' },
    { id: 'e', customer: 'จ', phone: '0855555555', dueDate: '2027-01-30' },
    { id: 'f', customer: 'ฉ', phone: '0866666666', dueDate: '2026-12-12', contacted: true },
  ]
  it('keeps unbooked with phone due within 7 days, overdue first, contacted later', () => {
    expect(serviceCallQueue(rows, today).map(e => e.c.id)).toEqual(['b', 'f', 'a'])
  })
  it('why text', () => {
    expect(serviceDueWhy('2026-12-10', today)).toBe('❗ เกินกำหนด 3 วัน')
    expect(serviceDueWhy('2026-12-13', today)).toBe('🔔 ครบกำหนดวันนี้')
    expect(serviceDueWhy('2026-12-15', today)).toBe('🗓 อีก 2 วันครบกำหนด')
  })
  it('pseudo customer carries model/plate', () => {
    const q = serviceCallQueue([{ id: 'x', customer: 'ซ', phone: '081-234-5678', dueDate: today, model: 'S07', plate: '1กข' }], today)
    expect(q[0].c).toMatchObject({ _pseudo: true, name: 'ซ', interestedModel: 'S07 · 1กข' })
  })
})
