import { describe, it, expect } from 'vitest'
import { quoteShowCard, loanShowCard } from './showCustomer.js'
describe('v1.0.2152 show customer card', () => {
  it('quote: net price, discounts, gifts, no internal fields', () => {
    const c = quoteShowCard({ vehicleLabel: 'DEEPAL S07', color: 'ขาว', customerName: 'คุณวิภา', basePrice: 1249000, regFee: 2900, discount: 30000, tradeIn: 200000, finalPrice: 1021900, downPayment: 250000, monthlyPayment: 15900, term: 60, salesperson: 'X', accessories: [{ name: 'ฟิล์ม', free: true, price: 9000 }, { name: 'ล้อ', price: 20000 }], validUntil: '2026-12-31' }, d => 'D:' + d)
    expect(c.title).toBe('DEEPAL S07 · ขาว')
    expect(c.sub).toBe('สำหรับคุณวิภา')
    expect(c.big.value).toBe('฿15,900')
    expect(c.rows.map(r => r[0])).toEqual(['ราคารถ', 'ค่าจดทะเบียน', 'ส่วนลด', 'รถเก่าเทิร์น', 'ราคาสุทธิ', 'เงินดาวน์'])
    expect(c.gifts).toEqual(['ฟิล์ม'])
    expect(c.note).toBe('ราคานี้ใช้ได้ถึง D:2026-12-31')
    expect(JSON.stringify(c)).not.toContain('X')
  })
  it('quote without discount field shows the price gap as discount', () => {
    const c = quoteShowCard({ basePrice: 1299000, finalPrice: 1249000 })
    expect(c.rows[1]).toEqual(['ส่วนลด', '− ฿50,000', 'good'])
    expect(quoteShowCard({ basePrice: 100, finalPrice: 100 }).rows.length).toBe(2)
  })
  it('loan: best bank big, up to 3 others', () => {
    const results = [1, 2, 3, 4, 5].map(i => ({ name: 'B' + i, rate: 2 + i / 10, pay: 15000 + i * 100 }))
    const c = loanShowCard({ model: 'S07', price: 1000000, downPct: 20, term: 60, results })
    expect(c.big.value).toBe('฿15,100')
    expect(c.rows[1]).toEqual(['เงินดาวน์ 20%', '฿200,000'])
    expect(c.others.length).toBe(3)
    expect(loanShowCard({ price: 1, results: [] }).big).toBe(null)
  })
})
