import { describe, it, expect } from 'vitest'
import { vendorRows, allOrders } from './vendorBook.js'
const orders = allOrders([{ id: 'p1', supplier: 'สยามอะไหล่', amount: 1000, status: 'received', requestDate: '2026-12-01T03:00:00Z' }, { id: 'p2', supplier: 'ร้านใหม่', amount: 500, status: 'cancelled', requestDate: '2026-11-01' }],
  [{ id: 'o1', supplierName: 'บริษัท สยามอะไหล่ จำกัด', total: 2500, status: 'confirmed', date: '2025-06-01', items: [{ name: 'กรอง', qty: 2 }] }])
describe('สมุดผู้ขายเล่มเดียว', () => {
  const rows = vendorRows({ year: 2026, orders, suppliers: [{ id: 's1', name: 'บริษัท สยามอะไหล่ จำกัด', category: 'parts', paymentTerms: 30, contact: '-' }], vendors: [{ id: 'v1', name: 'สยามอะไหล่', category: 'อะไหล่', contact: 'คุณนก 081-234-5678' }] })
  it('ชื่อเดียวกันจากสองสมุดเป็นรายเดียว ยอดจากใบสั่งซื้อทั้งสองที่', () => {
    expect(rows[0]).toMatchObject({ total: 3500, yearTotal: 1000, open: 1, last: '2026-12-01', contact: 'คุณนก', phone: '081-234-5678', terms: '30 วัน' })
    expect(rows[0].refs).toEqual([{ col: 'suppliers', id: 's1' }, { col: 'vendors', id: 'v1' }])
  })
  it('ร้านที่มีแต่ใบสั่งซื้อก็เห็น ใบที่ยกเลิกไม่นับยอด', () => expect(rows[1]).toMatchObject({ name: 'ร้านใหม่', total: 0, refs: [] }))
  it('เปลี่ยนชื่อแล้วใบสั่งซื้อเก่ายังตามมา', () => expect(vendorRows({ year: 2026, orders, suppliers: [{ id: 's', name: 'ศรีอะไหล่', aka: ['สยามอะไหล่'] }] }).find(v => v.name === 'ศรีอะไหล่').total).toBe(3500))
  it('ใบสั่งซื้อเดิมใช้สถานะเดียวกัน', () => expect(orders.find(o => o.id === 'o1')).toMatchObject({ status: 'ordered', _col: 'supplier_pos', amount: 2500, title: 'กรอง ×2' }))
})
