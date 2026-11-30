import { describe, it, expect } from 'vitest'
import { LINE_OPS, lineOpsAnswer } from './lineOps.js'

describe('LINE_OPS', () => {
  it('every kind answers on empty and on sample data without throwing', () => {
    const today = '2026-11-30'
    const raw = {
      bookings: [{ id: 'b1', status: 'ส่งมอบแล้ว', salesName: 'A', custName: 'มานะ', bookingDate: '2025-11-30', cutDate: '2025-12-05', actualDeliveryDate: '2025-12-05', model: 'S07' }, { id: 'b2', status: 'ถอนจอง', salesName: 'A', custName: 'ปิติ', bookingDate: '2026-11-02', cancelDate: '2026-11-10' }],
      customers: [{ id: 'c1', firstName: 'ชูใจ', assignedTo: 'A', createdAt: '2026-11-20', stage: 'hot', source: 'walkin' }, { id: 'c2', firstName: 'วีระ', createdAt: '2026-11-01' }],
      test_drives: [], walk_ins: [], trade_ins: [], insurance_renewals: [], vehicles: [], vehicle_orders: [],
    }
    for (const kind of Object.keys(LINE_OPS)) {
      expect(() => lineOpsAnswer(kind, {}, {}, today, () => true), kind).not.toThrow()
      const t = lineOpsAnswer(kind, {}, raw, today, () => true, 'ใครครบรอบซื้อรถเดือนนี้')
      expect(t === null || typeof t === 'string', kind).toBe(true)
    }
  })
  it('filters to the seller', () => {
    const raw = { customers: [{ id: 'c1', firstName: 'ชูใจ', assignedTo: 'A', createdAt: '2026-11-29' }, { id: 'c2', firstName: 'วีระ', assignedTo: 'B', createdAt: '2026-11-29' }] }
    const t = lineOpsAnswer('newcust', { period: 'month' }, raw, '2026-11-30', (r, who) => r[who] === 'A')
    expect(t).toContain('ลูกค้าใหม่เดือนนี้ 1 คน')
  })
})
