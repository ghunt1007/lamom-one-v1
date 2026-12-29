import { it, expect } from 'vitest'
import { checkReceive, afterReceive, orderedQty, receivedQty, remainQty } from './orderReceive.js'
import { orderNeeds } from './orderNeeds.js'
it('ทยอยรับรถจากใบสั่ง', () => {
  let o = { id: 'o', brand: 'DEEPAL', model: 'S07', color: 'ขาว', qty: 5, status: 'shipped' }
  o = { ...o, ...afterReceive(o, 2) }
  expect([orderedQty(o), receivedQty(o), remainQty(o), o.status]).toEqual([5, 2, 3, 'shipped'])
  expect(orderNeeds({ orders: [o] })[0].ordered).toBe(3)
  expect(checkReceive(o, 4, '').error).toContain('ค้างรับ 3')
  o = { ...o, ...afterReceive(o, 3) }
  expect([orderedQty(o), receivedQty(o), remainQty(o), o.status, o.qty]).toEqual([5, 5, 0, 'arrived', 5])
  expect(orderedQty({ status: 'arrived', qty: 2 })).toBe(2)
  expect(receivedQty({ status: 'arrived', qty: 2 })).toBe(2)
})
it('เลขตัวถังต้องไม่ซ้ำและไม่เกินจำนวน', () => {
  const o = { qty: 2, status: 'ordered' }
  expect(checkReceive(o, 2, 'LS5A3-00001\nls5a300001').error).toContain('ซ้ำ')
  expect(checkReceive(o, 1, 'AAAAAA1\nBBBBBB2').error).toContain('แต่รับ 1')
  expect(checkReceive(o, 1, 'AAAAAA1', [{ vin: 'aaaaaa1', status: 'sold' }]).error).toContain('มีในสต็อก')
  expect(checkReceive(o, 1, 'AAAAAA1', [{ vin: 'aaaaaa1', status: 'transit' }])).toEqual({ vins: ['AAAAAA1'], error: '' })
  expect(checkReceive(o, 2, '').error).toBe('')
})
