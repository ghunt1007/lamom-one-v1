import { describe, it, expect } from 'vitest'
import { priceBook, priceFields, oldPrices, carsOfVariant } from './priceBook.js'

const catalog = [
  { id: 'a', brand: 'Deepal', model: 'S05', variant: 'BEV MAX', year: 2026, price: 899000 },
  { id: 'b', brand: 'Deepal', model: 'S05', variant: 'BEV LITE', year: 2026, price: 799000, competitorPrice: 750000 },
  { id: 'c', brand: 'BYD', model: 'Seal', variant: 'AWD', year: 2025, price: 1500000 },
  { id: 'd', brand: 'Deepal', model: 'L07', variant: 'X', year: 2026, price: 0 },
]
const vehicles = [
  { id: '1', brand: 'DEEPAL', model: 'S05', variant: 'BEV Lite', status: 'available', price: 799000 },
  { id: '2', brand: 'DEEPAL', model: 'S05', variant: 'BEV LITE', status: 'sold', price: 799000 },
]
const today = '2026-12-29'

describe('ตารางราคา', () => {
  it('ใช้ฐานข้อมูลรุ่น เฉพาะยี่ห้อที่ร้านขายและมีราคา', () => {
    const book = priceBook({ catalog, vehicles, today })
    expect(book.map(m => m.id)).toEqual(['Deepal S05 2026'])
    expect(book[0]).toMatchObject({ from: 799000, to: 899000, stock: 1 })
    expect(book[0].cars.map(c => [c.v.id, c.stock])).toEqual([['b', 1], ['a', 0]])
    expect(book[0].signals.some(s => s.text.includes('คู่แข่งถูกกว่าเรา'))).toBe(true)
    expect(priceBook({ catalog, vehicles, today, all: true })).toHaveLength(2)
  })
  it('อ่านสต็อกไม่ได้ = ไม่แนะนำอะไร', () => expect(priceBook({ catalog, vehicles: null, today })[0].signals).toEqual([]))
  it('ราคาต่ำสุดสูงสุดขยับตามเฉพาะที่เคยเท่าราคาเดิม', () => {
    expect(priceFields({ price: 100, priceMin: 100, priceMax: 150 }, { price: 90 })).toEqual({ price: 90, competitorPrice: 0, priceMin: 90 })
  })
  it('ราคาในตารางเดิมที่ตรงอยู่แล้วไม่ต้องถาม', () => {
    const book = priceBook({ catalog, vehicles, today })
    expect(oldPrices([{ id: 'x', brand: 'Deepal', model: 'S05', basePrice: 899000 }, { id: 'y', brand: 'Deepal', model: 'S05', basePrice: 850000 }, { id: 'z', movedAt: 1, basePrice: 1 }], book).map(r => r.id)).toEqual(['y'])
  })
  it('จับรถในสต็อกตามรุ่นย่อย', () => expect(carsOfVariant(catalog[1], vehicles).map(c => c.id)).toEqual(['1']))
})
