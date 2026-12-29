import { describe, it, expect } from 'vitest'
import { depositPayments } from './depositRows.js'
import { cashOnHand } from './cashDrop.js'
import { dayMoney } from './cashierFlow.js'

describe('มัดจำนอกใบจองเข้ายอดจุดรับเงิน', () => {
  const rows = depositPayments([{ id: 'a', customer: 'ก', model: 'เช่ารถ', amount: 3000, method: 'เงินสด', date: '2026-12-28', createdAt: '2026-12-28T03:00:00.000Z' }, { id: 'b', amount: 500, method: 'โอน', date: '2026-12-28' }, { id: 'c', amount: 0, date: '2026-12-28' }])
  it('นับตามช่องทางและวันที่รับ', () => {
    expect(dayMoney({ payments: rows, day: '2026-12-28' })).toMatchObject({ cash: 3000, total: 3500, by: { transfer: 500 } })
    expect(rows[0].time).toBe('2026-12-28T03:00:00.000Z')
  })
  it('เงินสดค้างในร้านรวมมัดจำด้วย', () => expect(cashOnHand({ payments: rows }, '2026-12-29')).toMatchObject({ total: 3000, age: 1 }))
})
