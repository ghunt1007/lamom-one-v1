import { it, expect } from 'vitest'
import { promoRisk, mustReceive, promoRiskWhy } from './promoRisk.js'
import { priceToday, priceNext } from './priceNext.js'

const P = { id: 'p', type: 'brand', title: 'สิ้นปี', brand: 'DEEPAL', models: ['S05'], dateFrom: '2026-12-01', dateTo: '2026-12-31', conditions: 'ต้องจองและรับรถภายใน 31 ธ.ค.' }
const B = x => ({ brand: 'DEEPAL', model: 'S05', bookingDate: '2026-12-10', status: 'รอส่งมอบ', ...x })
it('รู้จากเงื่อนไขหรือที่ติ๊กไว้', () => {
  expect([mustReceive(P), mustReceive({ conditions: 'เฉพาะสีขาว' }), mustReceive({ receiveBy: true }), mustReceive({ ...P, receiveBy: false })]).toEqual([true, false, true, false])
})
it('เตือนเฉพาะคันที่ยังไม่นัดหรือนัดหลังหมดแคมเปญ', () => {
  const r = promoRisk([P], [B({ id: 1 }), B({ id: 2, deliveryDate: '2027-01-05' }), B({ id: 3, deliveryDate: '2026-12-30' }), B({ id: 4, status: 'ส่งมอบแล้ว' }), B({ id: 5, model: 'S07' }), B({ id: 6, bookingDate: '2026-11-01' })], '2026-12-29')
  expect(r.map(x => x.b.id)).toEqual([1, 2])
  expect(promoRiskWhy(r[0], '2026-12-29')).toBe('แคมเปญหมด 31/12/2569 (อีก 2 วัน) · ยังไม่ได้นัดรับรถ')
  expect(promoRisk([P], [B({})], '2026-12-01')).toEqual([])
})
it('ราคาที่ตั้งล่วงหน้าเปลี่ยนเองเมื่อถึงวัน', () => {
  const v = { price: 900000, nextPrice: 950000, nextFrom: '2027-01-01' }
  expect(priceToday(v, '2026-12-31').price).toBe(900000)
  expect(priceNext(v, '2026-12-31')).toEqual({ price: 950000, from: '2027-01-01', diff: 50000 })
  expect(priceToday(v, '2027-01-01')).toMatchObject({ price: 950000, wasPrice: 900000 })
  expect(priceNext(v, '2027-01-01')).toBe(null)
  expect(priceToday({ ...v, priceMin: 900000, priceMax: 1200000 }, '2027-01-02')).toMatchObject({ priceMin: 950000, priceMax: 1200000 })
})
