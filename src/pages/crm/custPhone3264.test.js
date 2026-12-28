import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
const js = readFileSync('src/pages/crm/Customers.js', 'utf8'), css = readFileSync('src/styles/mobile.css', 'utf8')
const order = sel => Number(css.match(new RegExp(`\\.wk-cols ${sel} \\{ order: (\\d+)`))?.[1])
describe('แฟ้มลูกค้าบนมือถือ (v1.0.3264)', () => {
  it('คำแนะนำและช่องสั่งงานมาก่อนรายละเอียด', () => {
    expect(order('\\.c360-hero')).toBeLessThan(order('#wk-followup-panel'))
    expect(order('#wk-followup-panel')).toBeLessThan(order('#wk-lami'))
    expect(order('#wk-lami')).toBeLessThan(order('\\.c360-info'))
  })
  it('คลาสที่ CSS ใช้ยังอยู่ในหน้า', () => {
    for (const k of ['wk-cols', 'wk-col"', 'wk-main', 'wk-acts']) expect(js).toContain(k)
  })
})
