// (v1.0.2256) กันถอยหลัง: การ์ดเตือน/สถานะในหน้าฝ่ายขาย·รายงาน ต้องใช้ --tone:<สี> (ขอบ+พื้นจางทั้งใบ ดู polish.css)
// ไม่กลับไปใช้ขีดสีด้านซ้าย (border-left:3px solid …) ที่เลิกใช้ไปใน v1.0.2244/2247
import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'

const dir = rel => new URL(rel, import.meta.url)
const pageFiles = rel => readdirSync(dir(rel)).filter(f => f.endsWith('.js') && !f.endsWith('.test.js')).map(f => rel + f)
// ข้อยกเว้นที่ตั้งใจ: เส้นไทม์ไลน์ใน DealCoach (ขีดยาวนำสายตา ไม่ใช่การ์ด) และ CSS ใน <style> ของ Dashboard
const ALLOWED = { '../pages/crm/DealCoach.js': 1, '../pages/Dashboard.js': 1 }

describe('tone cards (no side stripes on sales/analytics pages)', () => {
  const files = [...pageFiles('../pages/crm/'), ...pageFiles('../pages/analytics/'), '../pages/Dashboard.js']
  for (const f of files) {
    it(f.replace('../pages/', ''), () => {
      const src = readFileSync(dir(f), 'utf8')
      const n = (src.match(/border-left: ?[2-4]px solid/g) || []).length
      expect(n).toBeLessThanOrEqual(ALLOWED[f] || 0)
    })
  }

  it('polish.css turns --tone into a full tinted border', () => {
    const css = readFileSync(dir('./polish.css'), 'utf8')
    expect(css).toMatch(/\[style\*="--tone:"\][^{]*\{[^}]*border: 1px solid color-mix\(in srgb, var\(--tone\)/)
  })
})
