import { describe, it, expect } from 'vitest'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// (v1.0.2781) หน้าที่เรียกตัวช่วยกลาง (escHtml, showToast, formatDate ฯลฯ) โดยลืม import จะพังเฉพาะตอนมีข้อมูลจริง
// (เจอ 5 หน้า: จุดคุ้มทุน ประเมินผลงาน ROI การตลาด วางแผนระยะทาง EV แบ่งกลุ่มลูกค้า) — ตรวจทุกไฟล์ให้
const walk = d => readdirSync(d).flatMap(n => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : /\.js$/.test(n) && !/\.test\.js$/.test(n) ? [p] : [] })
const LIBS = ['src/utils/escape.js', 'src/utils/format.js', 'src/utils/modal.js', 'src/utils/copyText.js', 'src/core/store.js', 'src/core/db.js', 'src/core/router.js', 'src/core/companyScope.js', 'src/utils/bookingStatus.js', 'src/utils/bookingSync.js', 'src/utils/teamNotify.js', 'src/utils/importExport.js']
export function missingHelpers(code, names) {
  const src = code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
  return names.filter(n => {
    if (!new RegExp(`(?<![\\w$.'"\`/-])${n}\\(`).test(src)) return false
    return !new RegExp(`import[^'"]*\\b${n}\\b|function\\s*\\*?\\s*${n}\\b|(?:const|let|var)\\s+${n}\\b|[{,(]\\s*(?:\\w+\\s*:\\s*)?${n}\\s*[,})=]|\\b${n}\\s*=>`).test(src)
  })
}
describe('ตัวช่วยกลางต้อง import ก่อนใช้', () => {
  const names = [...new Set(LIBS.flatMap(f => [...readFileSync(f, 'utf8').matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(\w+)/g)].map(m => m[1])))].filter(n => n.length > 4)
  it('ตัวตรวจจับได้จริง', () => {
    expect(missingHelpers("import { escHtml as x } from 'y'\nel.innerHTML = `${escHtml(a)}`".replace('escHtml as x', 'z'), ['escHtml'])).toEqual(['escHtml'])
    expect(missingHelpers("import { escHtml } from 'y'\n`${escHtml(a)}`", ['escHtml'])).toEqual([])
  })
  it('ทุกไฟล์ใน src และ workers', () => {
    const bad = [...walk('src'), ...walk('workers')].filter(f => !/changelog/.test(f)).flatMap(f => missingHelpers(readFileSync(f, 'utf8'), names).map(n => `${f}: ${n}`))
    expect(bad).toEqual([])
  })
})
