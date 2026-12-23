import { describe, it, expect } from 'vitest'
import { quoteToWizard, quickBookingFields, wizardSale } from './quoteToBooking.js'
import { saleTotals } from './saleDoc.js'
import { contractAttachmentHtml, expenseNoticeHtml, commissionSheetHtml } from './dealerForms.js'

// ยอดที่ลูกค้าจ่ายทั้งหมด (ยอดจัด + จ่ายวันรับรถ + เงินจอง + รถเทิร์น) ต้องเท่ากับราคาสุทธิเสมอ
const quote = (o = {}) => { const q = { id: 'q', brand: 'DEEPAL', model: 'S07', basePrice: 1000000, regFee: 2900, discount: 20000, tradeIn: 0, downPayment: 200000, term: 60, rate: 2.5, accessories: [{ name: 'ฟิล์ม', price: 10000 }, { name: 'พรม', price: 4500, free: true }], ...o }
  q.finalPrice = q.basePrice + q.regFee + q.accessories.filter(a => !a.free).reduce((t, a) => t + a.price, 0) - q.discount - q.tradeIn; return q }
describe('ใบเสนอ → ใบจอง → เอกสารขาย ยอดตรงกัน (v1.0.2827)', () => {
  for (const [name, o] of [['discount + accessory', {}], ['trade-in', { tradeIn: 300000 }], ['plain', { discount: 0, accessories: [] }], ['equal', { discount: 10000 }], ['cash', { payType: 'cash', downPayment: 0, tradeIn: 300000 }]]) {
    it(name, () => {
      const q = quote(o), b = { ...quickBookingFields(quoteToWizard(q, [])), bookingDeposit: 5000 }
      const t = saleTotals(b)
      expect(t.financeAmount + t.balance + t.deposit).toBe(q.finalPrice)
      if (!t.cash) expect(t.balance).toBe(200000 + 2900 - 5000)
      for (const h of [contractAttachmentHtml, expenseNoticeHtml, commissionSheetHtml]) expect(h(b, {})).toContain(t.balance.toLocaleString('en-US'))
    })
  }
  it('a discount added after booking comes off once', () => {
    const b = { ...quickBookingFields(quoteToWizard(quote(), [])), bookingDeposit: 5000 }, was = saleTotals(b).balance
    b.sale = { ...b.sale, discount: 25000 }
    expect(saleTotals(b).balance).toBe(was - 5000)
    b.financeAmount = b.price - b.down // ธุรการแก้ยอดจัดเป็นแบบโชว์รูม → ส่วนลดหักวันรับรถทั้งหมด
    expect(saleTotals(b).inLoan).toBe(0)
  })
  it('showroom-style loans (price − down) still settle the discount at delivery', () => {
    const t = saleTotals({ price: 1199000, down: 70990, financeAmount: 1128010, financeCo: 'X', bookingDeposit: 4000, sale: { items: [], discount: 60000, regFee: 9900, redPlateDeposit: 3000 } })
    expect(t.inLoan).toBe(0); expect(t.balance).toBe(19890)
  })
  it('typed discount and accessories are kept', () => {
    expect(wizardSale({ discount: 0, accessories: 0 })).toBe(null)
    expect(wizardSale({ discount: 5000, accessories: 3000 })).toMatchObject({ discount: 5000, items: [{ salePrice: 3000 }] })
    expect(wizardSale({ discount: 7000, accessories: 10000, sale: { discount: 5000, regFee: 2900, items: [{ name: 'ฟิล์ม', salePrice: 10000 }] } })).toMatchObject({ discount: 7000, regFee: 2900, items: [{ name: 'ฟิล์ม' }] })
  })
})
