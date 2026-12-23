import { describe, it, expect } from 'vitest'
import { slipBookingPrefill, finBookingPrefill, sellerFromPaper, vehicleFromPaper, paperBookingPrefill, paperStartStep, mergeQuoteIntoPaper } from './paperBooking.js'

const V = [
  { brand: 'Deepal', model: 'S07 (2026)', variant: 'Standard', price: 1199000 },
  { brand: 'Deepal', model: 'S07 (2026)', variant: 'Max', price: 1299000 },
  { brand: 'Deepal', model: 'S05', variant: 'Pro', price: 899000 },
]
V[0].model = V[1].model = 'S07'
const bf = { bookingNo: 'BK-9', date: '2026-12-20', model: 'DEEPAL S07', variant: 'Max', color: 'ขาว', price: 1299000, discount: 20000, deposit: 5000, down: 200000, financeCo: 'TTB', months: 60, sales: 'นิด' }

describe('ใบจองกระดาษ → ฟอร์มจอง (2774)', () => {
  it('ชื่อเซลส์: ตรงคนเดียวเท่านั้น', () => {
    expect(sellerFromPaper('คุณนิด', ['นิด ใจดี', 'เอก'])).toBe('นิด ใจดี')
    expect(sellerFromPaper('นิด', ['นิด ใจดี', 'นิด รักงาน'])).toBe('')
    expect(sellerFromPaper('', ['นิด'])).toBe('')
  })
  it('รุ่นย่อย: คำตรง > ราคา (เมื่อกระดาษไม่บอก) · คำที่ไม่รู้จักเก็บไว้ ไม่เดา', () => {
    expect(vehicleFromPaper(bf, V)).toMatchObject({ brand: 'Deepal', model: 'S07', variant: 'Max', matched: true })
    expect(vehicleFromPaper({ model: 'DEEPAL S07', price: 1199000 }, V).variant).toBe('Standard')
    expect(vehicleFromPaper({ model: 'DEEPAL S07 Ultra', price: 1199000 }, V).variant).toBe('Ultra')
    expect(vehicleFromPaper({ model: 'S07', variant: 'Long Range', price: 1299000 }, V).variant).toBe('Long Range')
    expect(vehicleFromPaper({ model: 'XYZ' }, V)).toMatchObject({ model: 'XYZ', matched: false })
  })
  it('เติมครบ + วันที่/ส่วนลดผิดปกติไม่ใช้', () => {
    const p = paperBookingPrefill(bf, { customer: { id: 'c1', firstName: 'ก', lastName: 'ข', phone: '0811111111' }, vehicles: V, staff: ['นิด ใจดี'], today: '2026-12-22' })
    expect(p).toMatchObject({ custName: 'ก ข', customerId: 'c1', salesName: 'นิด ใจดี', price: 1299000, discount: 20000, down: 200000, bookingDeposit: 5000, installments: 60, bookingNo: 'BK-9', bookingDate: '2026-12-20', financeCo: 'TTB' })
    expect(paperStartStep(p)).toBe(4)
    const q = paperBookingPrefill({ ...bf, date: '2027-01-05', discount: 2000000, deposit: 0 }, { docCustomer: { name: 'ค', phone: '1' }, vehicles: V, today: '2026-12-22' })
    expect(q.bookingDate).toBeUndefined(); expect(q.discount).toBe(0); expect(q.custName).toBe('ค'); expect(paperStartStep(q)).toBe(3)
    expect(paperBookingPrefill({}, {})).toBe(null)
  })
  it('ใบเสนอเดิมรุ่นเดียวกัน: ได้ของแถม แต่ตัวเลขยึดกระดาษ', () => {
    const w = paperBookingPrefill(bf, { vehicles: V, today: '2026-12-22' })
    const f = { model: 'S07', quotationId: 'q1', price: 1250000, discount: 50000, down: 1, interestRate: 2.5, sale: { items: [{ name: 'ฟิล์ม' }], discount: 50000 } }
    expect(mergeQuoteIntoPaper(w, f)).toMatchObject({ quotationId: 'q1', price: 1299000, discount: 20000, down: 200000, interestRate: 2.5, sale: { discount: 20000, items: [{ name: 'ฟิล์ม' }] } })
    expect(mergeQuoteIntoPaper(w, { ...f, model: 'S05' })).toBe(null)
  })
  it('สลิปเงินจองที่ยังไม่มีใบจอง → เงินจอง + คิวการเงินตรวจยอด (2775)', () => {
    const c = { id: 'c1', firstName: 'ก', phone: '08', interestedModel: 'DEEPAL S07 Max', interestedColor: 'ดำ', assignedTo: 'นิด' }
    const p = slipBookingPrefill({ amount: 5000, paidAt: '2026-12-21T10:00', ref: '1234' }, c, { vehicles: V, today: '2026-12-22' })
    expect(p).toMatchObject({ bookingDeposit: 5000, bookingDate: '2026-12-21', model: 'S07', variant: 'Max', price: 1299000, colorOut: 'ดำ', salesName: 'นิด', extra: { paymentVerifyStatus: 'รอการเงินยืนยัน', paymentSlip: { amount: 5000, ref: '1234' } } })
    expect(paperStartStep(p)).toBe(2); expect(paperStartStep({ ...p, quotationId: 'q' })).toBe(4)
    const q = slipBookingPrefill({ amount: 5000 }, { id: 'c1', firstName: 'ก' }, { today: '2026-12-22' })
    expect(q.bookingDeposit).toBe(5000); expect(paperStartStep(q)).toBe(2)
    expect(mergeQuoteIntoPaper(q, { brand: 'Deepal', model: 'S05', variant: 'Pro', price: 899000, quotationId: 'q' })).toMatchObject({ model: 'S05', variant: 'Pro', price: 899000 })
    expect(slipBookingPrefill({ amount: 0 }, c)).toBe(null)
  })
  it('ไฟแนนซ์อนุมัติ → ใบจองจากใบยื่น (2775)', () => {
    const app = { id: 'f1', vehicle: 'DEEPAL S07 Standard', vehiclePrice: 1199000, downPayment: 300000, tenure: 72, rate: 2.25, bank: 'TTB' }
    expect(finBookingPrefill(app, { id: 'c1', firstName: 'ก' }, { vehicles: V, today: '2026-12-22' })).toMatchObject({ model: 'S07', variant: 'Standard', price: 1199000, down: 300000, installments: 72, interestRate: 2.25, financeCo: 'TTB', finAppId: 'f1' })
    expect(finBookingPrefill({ ...app, bookingId: 'b' }, { id: 'c1' })).toBe(null)
  })
})
