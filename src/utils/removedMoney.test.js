import { it, expect } from 'vitest'
import { removedMoney } from './removedMoney.js'
import { controlPoints } from './controlPoints.js'

it('นับรายการเงินที่ถูกลบหรือยกเลิกในเดือน พร้อมคนทำ', () => {
  const at = '2026-12-10T04:00:00.000Z', d = { deleted: true, deletedAt: at, deletedBy: 'เอก' }
  const r = removedMoney({
    cash_flow: [{ ...d, desc: 'ค่าน้ำ', amount: 500 }, { ...d, deletedAt: '2026-11-10T04:00:00.000Z', amount: 9 }, { amount: 7 }],
    expense_claims: [{ ...d, status: 'pending', amount: 100 }, { ...d, status: 'paid', staffName: 'วิภา', amount: 200, deletedAt: '2026-12-11T04:00:00.000Z' }],
    invoices: [{ status: 'cancelled', cancelledAt: at, no: 'IV1', items: [{ qty: 1, price: 1000 }] }, { status: 'cancelled', no: 'เก่า' }],
    accessory_sales: [{ cancelled: true, cancelledAt: at, cancelledBy: 'นก', total: 300 }],
  }, '2026-12')
  expect(r.map(x => x.kind)).toEqual(['ใบเบิก', 'รายการเงินสด', 'ใบแจ้งหนี้', 'ขายของแต่ง'])
  expect(r[2].amount).toBeGreaterThanOrEqual(1000)
  const p = controlPoints({ removed: r.slice(0, 2) }, '2026-12', '2026-12-29')
  expect(p[0].text).toContain('2 รายการ'); expect(p[0].sub).toContain('700 บาท'); expect(p[0].sub).toContain('(เอก)')
  expect(controlPoints({ removed: [] }, '2026-12', '2026-12-29')).toEqual([])
})
