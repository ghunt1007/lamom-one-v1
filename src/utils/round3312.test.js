import { describe, it, expect } from 'vitest'
import { labelRows } from './qrLabels.js'
import { sortPlans } from './planBook.js'
import { officeItems } from './officeDates.js'

describe('v1.0.3311 ป้าย QR และแผนงานขาย', () => {
  it('ป้ายราคาเก่าขึ้นก่อน รถที่ขายแล้วไม่อยู่', () => {
    const r = labelRows([{ id: 'a', price: 100, printed: true, labelPrice: 100 }, { id: 'b', price: 90, printed: true, labelPrice: 100 }, { id: 'c', price: 1 }, { id: 'd', status: 'sold' }, { id: 'e', printed: true, price: 5 }])
    expect(r.map(v => v.id + v._st)).toEqual(['bchanged', 'cnew', 'adone', 'edone'])
  })
  it('เลยกำหนดขึ้นก่อน เสร็จอยู่ท้าย', () => {
    const r = sortPlans([{ id: 'd', status: 'done', dueDate: '2026-01-01' }, { id: 't', dueDate: '2026-12-29' }, { id: 'o', status: 'doing', dueDate: '2026-12-01' }, { id: 'l', status: 'todo', dueDate: '2027-01-05', priority: 'low' }, { id: 'h', status: 'todo', dueDate: '2027-01-05', priority: 'high' }], '2026-12-29')
    expect(r.map(x => x.id).join('')).toBe('tohld'.replace('to', 'ot'))
  })
  it('ขึ้นปฏิทินเฉพาะที่ยังไม่เสร็จ', () => {
    const r = officeItems({ action_plans: [{ id: 'x', title: 'โทรตามลูกค้า', dueDate: '2026-12-29', salesName: 'สมชาย', status: 'todo' }, { id: 'y', dueDate: '2026-12-29', status: 'done' }] })
    expect(r).toHaveLength(1); expect(r[0].owner).toBe('สมชาย')
  })
})
import { partsPlan, stockLog } from './partsPlan.js'
describe('คลังอะไหล่', () => {
  const stock = [{ id: 'a', name: 'ผ้าเบรก', qty: 5, minQty: 2 }, { id: 'b', name: 'กรองแอร์', qty: 1, minQty: 2 }, { id: 'c', name: 'น้ำยา', qty: 0, minQty: 0 }, { id: 'd', name: 'ยาง', qty: 9, minQty: 2 }]
  const jobs = [{ createdAt: '2026-12-01', parts: [{ partId: 'a', name: 'ผ้าเบรก', qty: 45 }] }], orders = [{ status: 'ordered', items: [{ name: 'กรองแอร์', qty: 5, received: 3 }] }, { status: 'cancelled', items: [{ name: 'น้ำยา', qty: 9 }] }]
  const r = Object.fromEntries(partsPlan(stock, jobs, orders, '2026-12-29').map(p => [p.id, p]))
  it('บอกว่าพอกี่วันจากที่ใช้จริง', () => { expect(r.a).toMatchObject({ month: 15, days: 10, st: 'soon', order: 25 }); expect(r.d).toMatchObject({ days: null, st: 'ok', order: 0 }) })
  it('หักของที่สั่งแล้ว ใบที่ยกเลิกไม่นับ', () => { expect(r.b).toMatchObject({ coming: 2, order: 0, st: 'low' }); expect(r.c).toMatchObject({ coming: 0, order: 1, st: 'out' }) })
  it('เก็บประวัติปรับยอด 30 ครั้ง', () => expect(stockLog({ log: Array(30).fill(1) }, 2)).toHaveLength(30))
})
import { crmBoard, hotQuiet } from './crmBoard.js'
describe('ภาพรวมงานขาย', () => {
  it('ยอดขายนับเฉพาะรถที่ส่งมอบเดือนนี้', () => {
    const r = crmBoard([{ stage: 'lead', temperature: 'hot' }, { stage: 'delivered', temperature: 'hot' }], [{ delivered: true, soldDate: '2026-12-05', bookingDate: '2026-11-01', salePrice: 100 }, { delivered: false, bookingDate: '2026-12-01', salePrice: 900 }, { delivered: true, soldDate: '2026-11-05', bookingDate: '2026-11-01', salePrice: 50 }], '2026-12-29')
    expect(r).toEqual({ active: 1, hot: 1, booked: 1, sold: 1, value: 100 })
  })
  it('ลูกค้า Hot เงียบ นับจากติดต่อล่าสุด', () => {
    const now = Date.parse('2026-12-29T00:00:00Z')
    expect(hotQuiet([{ id: 1, stage: 'pp', temperature: 'hot', lastContactAt: '2026-12-28' }, { id: 2, stage: 'pp', temperature: 'hot', lastContactAt: '2026-12-20' }, { id: 3, stage: 'booking', temperature: 'hot', createdAt: '2026-01-01' }], now).map(c => c.id)).toEqual([2])
  })
})
