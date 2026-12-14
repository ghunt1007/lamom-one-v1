// (v1.0.2395) ป้ายสถานะ/ประเภทที่หาในตารางไม่เจอ (ข้อมูลเก่า/จาก Sheet ไม่มีสถานะ) เคยขึ้นคำว่า "undefined" บนจอ
// กันไม่ให้เขียนแบบ ${X?.label} / ${X?.icon} / ${X?.color} โดยไม่มีค่าสำรองกลับมาอีก
import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

function files(dir) {
  return readdirSync(dir).flatMap(f => { const p = join(dir, f); return statSync(p).isDirectory() ? files(p) : p.endsWith('.js') && !p.endsWith('.test.js') ? [p] : [] })
}

describe('no bare optional-chained labels in templates', () => {
  it('every ${x?.label|icon|color} has a fallback', () => {
    const bad = []
    const re = /\$\{[A-Za-z_$][\w$.[\]'"]*\?\.(label|icon|color)\}/g
    for (const f of [...files('src/pages'), ...files('src/components'), ...files('src/utils')]) {
      const m = readFileSync(f, 'utf8').match(re)
      if (m) bad.push(f + ': ' + m[0])
    }
    expect(bad).toEqual([])
  })
})
