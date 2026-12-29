import { describe, it, expect } from 'vitest'
import { lostDealsOf, lostWithin } from './lostDeals.js'
const bookings = [{ id: 'b1', status: 'ถอนจอง', cancelReason: 'กู้ไม่ผ่าน', price: 900, cancelDate: '2026-12-20', salesName: 'วิภา' }, { id: 'b2', status: 'ถอนจอง', deleted: true }, { id: 'b3', status: 'จอง' }]
const leads = [{ id: 'l1', isLost: true, phone: '0812345678', lostReason: 'แพง', lostAt: '2026-06-01', assignedTo: 'กมล' }]
const quotes = [{ id: 'q1', status: 'rejected', phone: '081-234-5678' }, { id: 'q2', status: 'rejected', phone: '0899999999', finalPrice: 800, rejectedAt: '2026-12-21', salesperson: 'กมล' }]
describe('lostDeals', () => {
  it('รวมสามทาง ไม่นับใบที่ลบ และไม่นับลูกค้าคนเดียวซ้ำ', () => expect(lostDealsOf({ bookings, leads, quotes }).map(d => d.id)).toEqual(['b1', 'l1', 'q2']))
  it('เห็นเฉพาะที่มีสิทธิ์', () => expect(lostDealsOf({ bookings, leads, quotes, sees: w => w === 'วิภา' }).map(d => d.id)).toEqual(['b1']))
  it('เลือกช่วงวัน', () => expect(lostWithin(lostDealsOf({ bookings, leads, quotes }), 90, Date.parse('2026-12-29')).map(d => d.id)).toEqual(['b1', 'q2']))
})
