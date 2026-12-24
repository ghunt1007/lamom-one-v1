import { it, expect } from 'vitest'
import { salesAlias } from './salesPhrase.js'

it('เล่าเรื่องลูกค้าสั้นๆ แล้วจดให้ แต่คำถามไม่ถูกจดเป็นโน้ต', () => {
  expect(salesAlias('ฝนรอโบนัส')).toBe('จด ฝน รอโบนัส')
  expect(salesAlias('ฝนติดบูโร')).toBe('จด ฝน ติดบูโร')
  expect(salesAlias('ฝนเลื่อนไปซื้อปีหน้า')).toBe('จด ฝน เลื่อนไปซื้อปีหน้า')
  expect(salesAlias('ฝนไฟแนนซ์ไม่ผ่าน ติดบูโร')).not.toMatch(/^จด/)
  for (const q of ['ฝนติดบูโรไหม', 'ลูกค้าติดบูโร', 'ถ้าติดบูโร', 'ใครติดบูโร']) expect(salesAlias(q), q).not.toMatch(/^จด/)
})

it('ถามรายคนแบบภาษาพูด', () => {
  expect(salesAlias('ฝนโทรไปกี่ครั้งแล้ว')).toBe('โทรหาฝนครั้งล่าสุดเมื่อไหร่')
  expect(salesAlias('วันนี้โทรไปกี่ครั้งแล้ว')).not.toContain('ครั้งล่าสุด')
  expect(salesAlias('เปลี่ยนรุ่นที่ฝนสนใจเป็น S07')).toBe('ฝน สนใจ S07')
  expect(salesAlias('ลูกค้าเก่าที่ครบ 1 ปี')).toBe('ใครรับรถครบปี')
})
