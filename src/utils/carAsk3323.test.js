import { describe, it, expect } from 'vitest'
import { houseAsk } from './houseAsk.js'
import { rivalText, accTopText } from './carAsk.js'

describe('v1.0.3323 เทียบคู่แข่ง · ใครขายของแต่งมากสุด', () => {
  it('จับคำถาม', () => {
    for (const q of ['S07 เทียบคู่แข่ง', 'S07 สู้คู่แข่งยังไง', 'คู่แข่งของ S07 มีรุ่นไหนบ้าง']) expect(houseAsk(q)).toEqual({ kind: 'rival', car: 'S07' })
    expect(houseAsk('ใครขายฟิล์มเยอะสุด')).toEqual({ kind: 'acctop', item: 'ฟิล์ม', prev: false })
    expect(houseAsk('ลูกค้าไปซื้อคู่แข่งกี่คน')?.kind).not.toBe('rival')
  })
  const V = [{ brand: 'Deepal', model: 'S07', price: 1000000, bodyType: 'SUV', fuel: 'BEV', range: 500, power: 250 }, { brand: 'BYD', model: 'Sealion 7', price: 1100000, bodyType: 'SUV', fuel: 'BEV', range: 540, power: 300 }]
  it('บอกทั้งข้อเหนือและข้อที่เขาดีกว่า', () => {
    const t = rivalText('S07', V)
    expect(t).toContain('BYD Sealion 7'); expect(t).toContain('เราถูกกว่า'); expect(t).toContain('เขาวิ่งไกลกว่า 40')
    expect(rivalText('S99', V)).toContain('ไม่พบรุ่น')
  })
  it('นับเฉพาะเดือนนั้นและไม่นับใบที่ยกเลิก', () => {
    const s = [{ soldBy: 'วิภา', createdAt: '2026-12-10T03:00:00Z', items: [{ name: 'ฟิล์มกรองแสง', qty: 2, price: 100 }, { name: 'พรม', qty: 1, price: 900 }] }, { soldBy: 'เอก', createdAt: '2026-12-11T03:00:00Z', cancelled: true, items: [{ name: 'ฟิล์ม', qty: 9, price: 100 }] }]
    const t = accTopText(s, '2026-12', 'เดือนนี้', 'ฟิล์ม')
    expect(t).toContain('1. วิภา 2 ชิ้น · ฿200'); expect(t).not.toContain('เอก')
  })
})
