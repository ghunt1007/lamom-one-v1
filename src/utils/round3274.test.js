import { describe, it, expect } from 'vitest'
import { pickShopRate, rateVal, flatPay } from './shopRate.js'
import { parseQuoteCreate, quoteRecordFromLine } from './quoteLineCmd.js'
import { quickBookingFields } from './quoteToBooking.js'
import { replanOptions } from './installment.js'
import { compareShowCard, modelShowCard } from './showCustomer.js'
import { payShowArgs, realSpecRate } from './payQuestions.js'

const banks = [{ name: 'ก', rates: { 60: 2.5, 72: 0 } }, { name: 'ข', rates: { 60: 2.3 } }, { name: 'ค', deleted: true, rates: { 60: 1 } }]
const prog = [{ type: 'finance', title: 'พิเศษ', financeCo: 'ง', brand: 'Deepal', models: ['S07'], dateFrom: '2026-12-01', dateTo: '2026-12-31', rates: [{ down: 25, months: 60, rate: 1.99 }] }]
const V = { brand: 'Deepal', model: 'S07', variant: 'Pro', price: 1000000 }

describe('ดอกเบี้ยจริงของร้าน (v1.0.3274)', () => {
  it('ใช้ตัวต่ำสุดที่เข้าเงื่อนไข · ไม่มี = null', () => {
    expect(pickShopRate({ banks }, { months: 60 })).toMatchObject({ rate: 2.3, name: 'ข', camp: false })
    expect(pickShopRate({ banks }, { months: 72 })).toBeNull()
    const src = { banks, programs: prog, today: '2026-12-28' }
    expect(pickShopRate(src, { car: 'Deepal S07 Pro', months: 60, downPct: 25 })).toMatchObject({ rate: 1.99, camp: true })
    expect(pickShopRate(src, { car: 'Deepal S07 Pro', months: 60, downPct: 10 }).rate).toBe(2.3)
    expect(pickShopRate(src, { car: 'Deepal S05', months: 60, downPct: 25 }).rate).toBe(2.3)
  })
  it('ว่างไม่ใช่ 0%', () => {
    expect([rateVal(''), rateVal(null), rateVal('0'), rateVal('2.5')]).toEqual([null, null, 0, 2.5])
    expect(flatPay(600000, '', 60)).toBe(0); expect(flatPay(600000, 0, 60)).toBe(10000)
  })
  it('ใบเสนอจาก LINE: พิมพ์ดอกเบี้ยได้ · ไม่รู้ = ไม่คิดค่างวด', () => {
    expect(parseQuoteCreate('ออกใบเสนอ สมชาย S07 ดาวน์ 20% 72 งวด ดอก 2.5%')).toMatchObject({ rate: 2.5, months: 72, downPct: 20, words: 'สมชาย S07' })
    expect(quoteRecordFromLine({ name: 'ก', v: V, rate: null })).toMatchObject({ rate: null, monthlyPayment: 0 })
    expect(quoteRecordFromLine({ name: 'ก', v: V, rate: 0 }).monthlyPayment).toBeGreaterThan(0)
  })
  it('จองเร็ว แผนผ่อนใหม่ และจอโชว์ลูกค้า ไม่คิดจากดอกเบี้ยเดา', () => {
    expect(quickBookingFields({ model: 'S07', price: 1e6, down: 2e5 }).monthly).toBe(0)
    expect(replanOptions(1e6, 0, null)).toEqual([])
    expect(compareShowCard([{ title: 'a', price: 1e6 }, { title: 'b', price: 9e5 }]).table).toBeNull()
    expect(modelShowCard({ price: 1e6, rate: null }).big).toBeNull()
    expect(payShowArgs({ price: 1e6 }).rate).toBeNull(); expect(realSpecRate({ price: 1e6 }, 60, 20)).toBeNull()
  })
})
