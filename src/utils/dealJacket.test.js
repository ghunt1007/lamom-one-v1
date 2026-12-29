import { it, expect } from 'vitest'
import { dealJackets } from './dealJacket.js'
const full = { id: 'a', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-26', vin: 'LVX1', price: 900000, cost: 850000, margin: 30000, totalIncome: 30000, financeCo: 'ธนาคารทดสอบ', financeAmount: 700000, finPaidAmount: 700000 }
it('คันที่ครบไม่ขึ้น คันที่ขาดบอกว่าขาดอะไร', () => {
  const r = dealJackets([full, { ...full, id: 'b', finPaidAmount: 0, cost: 0 }, { ...full, id: 'c', actualDeliveryDate: '2026-12-10', finPaidAmount: 0 }, { ...full, id: 'd', status: 'รอส่งมอบ' }, { ...full, id: 'e', actualDeliveryDate: '2026-11-10' }, { ...full, id: 'f', financeCo: 'ซื้อสด', financeAmount: 0, finPaidAmount: 0 }], '2026-12')
  expect(r.cars).toBe(4); expect(r.ok).toBe(3)
  expect(r.open.map(x => [x.b.id, x.gaps])).toEqual([['b', ['ต้นทุนรถ', 'ไฟแนนซ์โอนค่ารถ']]])
})
