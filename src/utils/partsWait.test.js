import { describe, it, expect } from 'vitest'
import { waitList, waitRows, waitText, toOrder } from './partsWait.js'
const stock = [{ id: 'a', name: 'ผ้าเบรก', qty: 1, unitCost: 500 }, { id: 'b', name: 'กรองแอร์', qty: 0, unitCost: 90 }]
const j = (id, waitSince, ...waitParts) => ({ id, status: 'waiting_parts', waitSince, waitParts })
describe('งานที่รออะไหล่', () => {
  it('ของมีชิ้นเดียวให้งานที่รอนานกว่า', () => {
    const r = waitRows([j('2', '2026-12-20', { name: 'ผ้าเบรก', qty: 1 }), j('1', '2026-12-10', { name: 'ผ้าเบรก', qty: 1 })], stock, [], '2026-12-29')
    expect(r.map(x => [x.job.id, x.ready, x.days])).toEqual([['1', true, 19], ['2', false, 9]]); expect(r[1].items[0].st).toBe('none')
    expect(toOrder(r, stock)).toEqual([{ name: 'ผ้าเบรก', order: 1, unitCost: 500 }])
  })
  it('สั่งแล้ว เลยกำหนด และชื่อที่ไม่มีในคลัง', () => {
    const o = [{ status: 'ordered', expectedDate: '2027-01-02', items: [{ name: 'กรองแอร์', qty: 2, received: 1 }] }, { status: 'partial', expectedDate: '2026-12-20', items: [{ name: 'กระจกมองข้าง ', qty: 1 }] }, { status: 'cancelled', items: [{ name: 'คอยล์', qty: 5 }] }]
    const [r] = waitRows([j('1', '2026-12-10', { name: 'กรองแอร์', qty: 1 }, { name: 'กระจกมองข้าง', qty: 1 }, { name: 'คอยล์', qty: 1 })], stock, o, '2026-12-29')
    expect(r.items.map(i => i.st)).toEqual(['coming', 'late', 'none']); expect(r.ready).toBe(false); expect(waitText(r.items[0])).toContain('2027-01-02')
  })
  it('ไม่ได้จดว่ารอชิ้นไหน = ไม่บอกว่าพร้อม', () => expect(waitRows([{ id: 'x', status: 'waiting_parts' }, { id: 'y', status: 'done' }], stock, [], '2026-12-29')).toMatchObject([{ ready: false, items: [] }]))
  it('รายการที่พิมพ์', () => expect(waitList([{ name: ' ผ้าเบรก ', qty: '' }, { name: 'ผ้าเบรก', qty: 2 }, { name: '' }], stock)).toEqual([{ name: 'ผ้าเบรก', qty: 3, partId: 'a' }]))
})
