import { describe, it, expect } from 'vitest'
import { quoteShowCard, loanShowCard, downOptions, modelShowCard } from './showCustomer.js'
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
  it('v1.0.2155 down options table (flat rate), marks current down', () => {
    const o = downOptions(1000000, 3, 60, 22)
    expect(o.map(x => x.pct)).toEqual([10, 15, 20, 22, 25, 30])
    const r20 = o.find(x => x.pct === 20)
    expect(r20.down).toBe(200000)
    expect(r20.pay).toBe(Math.round((800000 + 800000 * 0.03 * 5) / 60))
    expect(o.find(x => x.current).pct).toBe(22)
    expect(downOptions(0, 3, 60)).toEqual([])
    const c = loanShowCard({ model: 'S07', price: 1000000, downPct: 20, term: 60, results: [{ name: 'B', rate: 3, pay: 15333 }] })
    expect(c.table.rows.find(r => r[2] === 'cur')[0]).toBe('ดาวน์ 20% (฿200,000)')
    expect(quoteShowCard({ finalPrice: 1000000, downPayment: 250000, rate: 2.5, term: 72 }).table.rows.length).toBe(5)
    const qt = quoteShowCard({ finalPrice: 1249000, downPayment: 250000, monthlyPayment: 19000, rate: 2.5, term: 60 }).table.rows
    expect(qt.length).toBe(5)
    expect(qt.find(r => r[2] === 'cur')).toEqual(['ดาวน์ 20% (฿250,000)', '฿19,000/ด.', 'cur'])
    expect(quoteShowCard({ finalPrice: 1000000 }).table).toBe(null)
  })
  it('v1.0.2156 model card from customer calc', () => {
    const c = modelShowCard({ title: 'S07 Pro', customerName: 'วิภา', price: 1000000, downPct: 0, term: 72, rate: 2.79, promos: ['ฟรีประกันชั้น 1'] })
    expect(c.sub).toBe('สำหรับคุณวิภา')
    expect(c.big.value).toBe('฿' + Math.round((1000000 + 1000000 * 0.0279 * 6) / 72).toLocaleString('en-US'))
    const d = modelShowCard({ price: 1000000, downPct: 20, term: 72, rate: 2.79, promos: ['ฟรีประกันชั้น 1'] })
    expect(d.big.value).toBe('฿' + Math.round((800000 + 800000 * 0.0279 * 6) / 72).toLocaleString('en-US'))
    expect(d.gifts).toEqual(['ฟรีประกันชั้น 1'])
  })
})
import { payShowArgs } from './payQuestions.js'
describe('v1.0.2157 LAMI pay answer → show card args', () => {
  it('uses spec months/down, defaults 60 งวด/20%', () => {
    expect(payShowArgs({ car: 'DEEPAL S07 (รุ่นเริ่มต้น)', price: 1000000, rate: 2.5 })).toEqual({ title: 'DEEPAL S07', price: 1000000, downPct: 20, term: 60, rate: 2.5 })
    expect(payShowArgs({ price: 900000, downPct: 30, months: 84, real: { 84: { rate: 3.1 } } })).toMatchObject({ downPct: 30, term: 84, rate: 3.1 })
  })
})

describe('compareShowCard (v1.0.2167)', () => {
  it('lists price per model and same-terms monthly, cheapest highlighted', async () => {
    const { compareShowCard } = await import('./showCustomer.js')
    const c = compareShowCard([{ title: 'A', price: 1000000 }, { title: 'B', price: 800000 }, { title: 'X', price: 0 }], { downPct: 20, term: 72, rate: 3 })
    expect(c.rows).toEqual([['A', '฿1,000,000'], ['B', '฿800,000']])
    expect(c.table.rows[1][0]).toBe('B (ดาวน์ ฿160,000)')
    expect(c.table.rows[1][1]).toBe('฿10,489/ด.')
    expect(c.table.rows[1][2]).toBe('cur')
    expect(c.table.rows[0][2]).toBe('')
  })
})
