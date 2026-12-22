import { describe, it, expect } from 'vitest'
import { sellersWithCustomers, matchSeller, planHandover, handoverSummary, applyHandover, reverseHandover } from './handover.js'
const C = (id, o = {}) => ({ id, assignedTo: 'เอ ใจดี', stage: 'lead', ...o })
const customers = [C('1', { stage: 'pp', temperature: 'hot' }), C('2', { stage: 'pp', temperature: 'hot' }), C('3'), C('4', { assignedTo: 'บี' }), C('5', { isLost: true }), C('6', { deleted: true }), C('7', { assignedTo: 'คุณเอ ใจดี' })]
describe('handover', () => {
  it('นับเฉพาะลูกค้าที่ยังเดินอยู่ และจับคู่ชื่อเล่น/ชื่อหน้าได้', () => {
    const s = sellersWithCustomers(customers)
    expect(s.map(x => x.n)).toEqual([4, 1])
    expect(matchSeller(s, 'นายเอ ใจดี')?.n).toBe(4)
    expect(matchSeller(s, 'บีม สวย', 'บี')?.name).toBe('บี')
    expect(matchSeller(s, 'ซี')).toBe(null)
  })
  it('แบ่งเท่ากัน ลูกค้าร้อนกระจายคนละคน งานตามลูกค้าไป ใบจองไม่ถูกแตะ', () => {
    const p = planHandover({ from: 'เอ ใจดี', to: ['ซี', 'ดี', 'เอ ใจดี'], customers,
      followups: [{ id: 'f1', customerId: '2', salesperson: 'เอ ใจดี', status: 'pending' }, { id: 'f2', customerId: '2', salesperson: 'เอ ใจดี', status: 'done' }, { id: 'f3', customerId: '1', salesperson: 'ฝ่ายบริการ', status: 'pending' }, { id: 'f4', customerId: '4', salesperson: 'เอ ใจดี', status: 'pending' }],
      test_drives: [{ id: 't1', customerId: '1', staff: 'เอ ใจดี', status: 'scheduled' }], quotations: [{ id: 'q1', customerId: '', salesperson: 'เอ ใจดี', status: 'sent' }], bookings: [{ id: 'b', salesName: 'เอ ใจดี' }] })
    const to = id => p.writes.find(w => w.id === id)?.to
    expect(p.per).toEqual([{ name: 'ซี', n: 2 }, { name: 'ดี', n: 2 }])
    expect([to('1'), to('2'), to('f1'), to('t1'), to('f4'), to('q1')]).toEqual(['ซี', 'ดี', 'ดี', 'ซี', 'บี', 'ซี'])
    expect(p.writes.some(w => ['f2', 'f3', '4', '5', '6', 'b'].includes(w.id))).toBe(false)
    expect(handoverSummary(p.counts)).toBe('ลูกค้า 4 คน · นัดโทร 2 · ใบเสนอ 1 · นัดทดลองขับ 1')
  })
  it('ไม่เลือกคนรับ/โอนให้ตัวเอง = ไม่ทำอะไร', () => {
    expect(planHandover({ from: 'เอ ใจดี', to: ['เอ ใจดี'], customers }).writes).toEqual([])
    expect(planHandover({ from: '', to: ['บี'], customers }).writes).toEqual([])
  })
  it('ย้อนกลับเฉพาะที่โอนสำเร็จ', async () => {
    const st = {}, upd = async (c, id, x) => { if (id === '3') throw new Error('x'); st[id] = x.assignedTo }
    const p = planHandover({ from: 'เอ ใจดี', to: ['บี'], customers }), r = await applyHandover(p.writes, upd)
    expect([r.done.length, r.failed, st['1']]).toEqual([3, 1, 'บี'])
    await applyHandover(reverseHandover(r.done), upd)
    expect(st).toEqual({ 1: 'เอ ใจดี', 2: 'เอ ใจดี', 7: 'คุณเอ ใจดี' })
  })
})
