import { it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { MANUAL_NOTES } from './manualNotes.js'
it('ทุกปุ่มเปิดหน้าในคู่มือไปหน้าที่มีจริง', () => {
  const r = readFileSync('src/core/router.js', 'utf8'), merged = r.slice(r.indexOf('MERGED_ROUTES'))
  for (const [, q, a, go] of MANUAL_NOTES) {
    expect(a.length, q).toBeGreaterThan(20)
    if (go) { const p = go.split('?')[0]; expect(r.includes(`'${p}'`), q).toBe(true); expect(merged.includes(`'${p}': '`), q).toBe(false) }
  }
})
