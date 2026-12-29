import { plateLeft } from './plateList.js'
import { describe, it, expect } from 'vitest'
import { openBalances, balanceSheet } from './openBalances.js'
const D = '2026-12-31', go = x => openBalances(x, D).sums
const B = x => ({ id: '1', custName: 'ก', bookingDate: '2026-12-20', bookingDeposit: 5000, status: 'รอรถ', ...x })
it('เงินจอง: ยังไม่ส่งมอบหรือส่งมอบหลังวันตัดยอด = เงินรับล่วงหน้า', () => {
  expect(go({ bookings: [B({}), B({ status: 'ส่งมอบแล้ว', actualDeliveryDate: '2027-01-02' }), B({ status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-30' }), B({ bookingDate: '2027-01-01' })] })).toEqual({ 'เงินจองรับล่วงหน้า': 10000 })
})
it('ถอนจองหลังวันตัดยอดยังเป็นเงินรับล่วงหน้า ถอนก่อนและยังไม่คืนเป็นรอคืน', () => {
  expect(go({ bookings: [B({ status: 'ถอนจอง', cancelDate: '2027-01-03' }), B({ status: 'ถอนจอง', cancelDate: '2026-12-25' }), B({ status: 'ถอนจอง', cancelDate: '2026-12-25', refundStatus: 'คืนเงินแล้ว', refundedAt: '2026-12-28' }), B({ status: 'ถอนจอง', cancelDate: '2026-12-25', refundStatus: 'คืนเงินแล้ว', refundedAt: '2027-01-04' })] }))
    .toEqual({ 'เงินจองรับล่วงหน้า': 5000, 'เงินจองรอคืนลูกค้า': 10000 })
})
it('ไฟแนนซ์โอนหลังวันตัดยอด = ลูกหนี้ ณ วันนั้น', () => {
  const f = { status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-28', bookingDeposit: 0, financeAmount: 700000, financeCo: 'กสิกร' }
  expect(go({ bookings: [B(f), B({ ...f, finPaidAmount: 700000, finPaidDate: '2027-01-05' }), B({ ...f, finPaidAmount: 700000, finPaidDate: '2026-12-30' })] })).toEqual({ 'ลูกหนี้ไฟแนนซ์': 1400000 })
})
it('เจ้าหนี้ ใบเบิก เงินเดือน', () => {
  const b = openBalances({ orders: [{ supplier: 'ร้าน', billAmount: 1000, billDate: '2026-12-10' }, { billAmount: 500, billDate: '2026-12-10', paidDate: '2026-12-20' }, { status: 'received', amount: 300, requestDate: '2026-12-15' }],
    claims: [{ status: 'approved', date: '2026-12-29', amount: 200 }, { status: 'paid', paidDate: '2026-12-30', date: '2026-12-29', amount: 90 }],
    payroll: [{ month: '2026-12', status: 'draft', base: 15000 }, { month: '2026-12', status: 'paid', paidAt: '2026-12-30', base: 9 }, { month: '2027-01', base: 1 }] }, D)
  expect(b.sums).toEqual({ 'เจ้าหนี้ผู้ขาย': 1000, 'รับของแล้วยังไม่มีบิล': 300, 'ใบเบิกค้างจ่ายพนักงาน': 200, 'เงินเดือนค้างจ่าย': 15000 })
  expect(balanceSheet(b)).toHaveLength(8)
})
describe('ป้ายแดงหลังได้ป้ายขาว', () => {
  const b = x => ({ id: 'p', status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-12-10', cutDate: '2026-12-10', custName: 'ก', redPlate: 'ก-1', whitePlate: '1กก 1', whitePlateDate: '2026-12-25', sale: { redPlateDeposit: 3000 }, ...x })
  it('ยังเหลืออะไร และมัดจำที่ร้านถืออยู่', () => {
    expect(plateLeft(b())).toEqual(['given', 'red', 'deposit'])
    expect(plateLeft(b({ whitePlate: '' }))).toEqual([])
    expect(plateLeft(b({ whitePlateDate: '', sale: {}, actualDeliveryDate: '2026-11-10' }))).toEqual([])
    expect(plateLeft(b({ plateGivenDate: '2026-12-26', redReturnedDate: '2026-12-26', redDepositBackDate: '2026-12-26' }))).toEqual([])
    const k = 'มัดจำป้ายแดงที่ต้องคืนลูกค้า'
    expect(openBalances({ bookings: [b()] }, '2026-12-31').sums[k]).toBe(3000)
    expect(openBalances({ bookings: [b({ redDepositBackDate: '2026-12-26' })] }, '2026-12-31').sums[k]).toBeUndefined()
    expect(openBalances({ bookings: [b({ redDepositBackDate: '2027-01-02' })] }, '2026-12-31').sums[k]).toBe(3000)
  })
})
