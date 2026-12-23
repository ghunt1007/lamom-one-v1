import { it, expect } from 'vitest'
import { thaiMoney } from './thaiNumerals.js'
import { normalizeQuery } from './queryNormalize.js'
import { parseStockSpec, stockAnswer } from './stockQuestions.js'

it('เงินที่พิมพ์เป็นคำ → ตัวเลข', () => {
  for (const [a, b] of [['ดาวน์แสนนึง', 'ดาวน์ 100000'], ['งบแปดแสนห้า', 'งบ 850000'], ['ลดหมื่นห้า', 'ลด 15000'], ['แสนสองหมื่น', '120000'], ['สองแสนห้าหมื่น', '250000'], ['ครึ่งล้าน', '500000'], ['ล้านสอง', '1200000'], ['8 แสนห้า', '850000'], ['ล้านครึ่ง', '1500000'], ['สามหมื่น', '30000'], ['ล้านสองแสน', '1200000']]) expect([a, thaiMoney(a)]).toEqual([a, b])
})
it('ไม่แตะที่ไม่ใช่เงิน หรือที่ของเดิมอ่านได้', () => {
  for (const s of ['ดาวน์ 3 แสน', 'นัดคุณแสนพรุ่งนี้สองทุ่ม', 'พันธกานต์สนใจ S07', 'บ่ายสองโมง', 'งบ 1.2 ล้าน', 'ขายได้หมื่นสามคัน']) expect([s, thaiMoney(s).replace(/ /g, '').includes('0000')]).toEqual([s, false])
  expect(normalizeQuery('จดวิภา บอกว่างบแสนนึง')).toContain('แสนนึง')
})
it('ถามสีที่ไม่มีในสต็อก → บอกตรงๆ ว่าไม่มี และบอกสีที่มี', () => {
  const vs = [{ brand: 'DEEPAL', model: 'S05', color: 'ดำ', status: 'available', arrivedAt: '2026-12-01' }, { brand: 'DEEPAL', model: 'S07', color: 'ขาวมุก', status: 'available', arrivedAt: '2026-12-01' }, { brand: 'DEEPAL', model: 'S07', color: 'น้ำเงิน', status: 'available', arrivedAt: '2026-12-01' }]
  const ask = q => stockAnswer({ vehicles: vs, spec: parseStockSpec(q, vs), today: '2026-12-24' }).text
  expect(ask('S05 สีขาวมีของไหม')).toContain('S05 สีขาว ไม่มีพร้อมขายตอนนี้')
  expect(ask('S05 สีขาวมีของไหม')).toContain('สีอื่นที่พร้อมขาย: ดำ 1')
  expect(ask('S07 สีขาวมีไหม')).toContain('พร้อมขาย 1 คัน')
  expect(ask('S07 สีเงินมีไหม')).toContain('ไม่มีพร้อมขาย')
  expect(ask('S07 สีน้ำเงินมีไหม')).toContain('พร้อมขาย 1 คัน')
})
it('LINE: ถามสีที่ไม่มี → บอกสีอื่น · ผ่อนเท่านี้ต้องดาวน์เท่าไหร่', async () => {
  const { stockLineAnswer } = await import('./stockList.js')
  const vs = [{ brand: 'DEEPAL', model: 'S05', color: 'ดำ', status: 'available' }, { brand: 'DEEPAL', model: 'S05', color: 'น้ำเงิน', status: 'available' }]
  for (const q of ['S05 สีขาว', 'S05 ขาว', 'S05 สีเงิน']) expect(stockLineAnswer(vs, { q })).toContain('สีอื่นที่พร้อมขาย: DEEPAL S05 ดำ ×1, น้ำเงิน ×1')
  expect(stockLineAnswer(vs, { q: 'S05 ดำ' })).toContain('พร้อมขาย 1 คัน')
  const { parsePaySpec, payAnswer } = await import('./payQuestions.js')
  const cat = [{ brand: 'DEEPAL', model: 'S05', price: 800000, year: 2026 }], ans = q => payAnswer(parsePaySpec(normalizeQuery(q), cat))
  expect(ans('S05 ผ่อนหมื่นนึงต้องดาวน์เท่าไหร่')).toContain('ให้ค่างวดไม่เกิน ฿10,000/เดือน')
  expect(ans('อยากผ่อน S05 เดือนละไม่เกิน 12,000 60 งวด ต้องดาวน์เท่าไหร่')).toMatch(/฿12,000\/เดือน[^•]*• 60 งวด → ฿\d/)
  expect(ans('S05 ผ่อน 60 งวด ดาวน์เท่าไหร่')).not.toContain('🎯')
})
it('ใบเสนอ/ค่างวดแบบพิมพ์สั้น · ใครขายดีสุดตอนต้นเดือน', async () => {
  const { salesPhraseRewrite } = await import('./salesPhrase.js')
  expect(salesPhraseRewrite('ใบเสนอวิภา S07 ดาวน์ 20% 60 งวด')).toBe('ออกใบเสนอ วิภา S07 ดาวน์ 20% 60 งวด')
  for (const q of ['ใบเสนอวิภา', 'ใบเสนอวิภา S07 ตกลง', 'ใบเสนอรุ่น S07 กี่ใบ', 'ใบเสนอวิภา 7 วัน']) expect(String(salesPhraseRewrite(q) || '')).not.toMatch(/^ออกใบเสนอ/)
  const { maybePayQuestion } = await import('./payQuestions.js')
  expect(maybePayQuestion('ราคา 899,000 ดาวน์ 25% 72 งวด')).toBe(true)
  expect(maybePayQuestion('ออกใบเสนอ วิภา S07 ดาวน์ 25% 72 งวด')).toBe(false)
  const mb = await import('./monthBrief.js')
  expect(mb.isMonthQuestion('เดือนนี้จะส่งมอบได้กี่คัน')).toBe(false)
  expect(mb.isMonthQuestion('เดือนนี้ส่งมอบได้กี่คัน')).toBe(true)
  const st = mb.monthStats({ today: '2026-12-01', bookings: [{ id: 'a', status: 'รอรถ', bookingDate: '2026-11-20', salesName: 'วิภา', model: 'S07' }] })
  expect(mb.monthBriefText(st, { sellers: true })).toContain('อันดับ 3 เดือนล่าสุด\n1. วิภา')
  expect(mb.monthBriefText(st, { models: true })).toContain('ดู 3 เดือนล่าสุดแทน')
  expect(mb.monthBriefText(st)).not.toContain('3 เดือนล่าสุด')
})
