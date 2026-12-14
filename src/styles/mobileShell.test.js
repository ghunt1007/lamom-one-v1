// (v1.0.2344) บนมือถือ เนื้อหาต้องเต็มจอเสมอ — เดิม .main-wrap.sidebar-collapsed (64px) ชนะกฎมือถือ .main-wrap{margin-left:0}
// เพราะ specificity สูงกว่า → ถ้าเคยย่อเมนู (หรือเลย์เอาต์องค์กรเป็นแบบย่อ) จอมือถือเว้นซ้าย ~64px และเนื้อหาล้นขวา
import { describe, it, expect } from 'vitest'
import fs from 'fs'
import path from 'path'

const css = f => fs.readFileSync(path.resolve(__dirname, f), 'utf8')

describe('mobile shell full width', () => {
  it('phone media query resets margin for collapsed sidebar too', () => {
    const s = css('layout.css')
    const i = s.indexOf('@media (max-width: 768px), (max-height: 500px) and (pointer: coarse) {\n  .sidebar {')
    expect(i).toBeGreaterThan(-1)
    const block = s.slice(i, s.indexOf('\n}', i))
    expect(block).toMatch(/\.main-wrap\.sidebar-collapsed[^{]*\{\s*margin-left:\s*0/)
  })
  it('mobile.css forces no left margin on data-device mobile', () => {
    expect(css('mobile.css')).toMatch(/html\[data-device="mobile"\] \.main-wrap\.sidebar-collapsed\s*\{\s*margin-left:\s*0 !important/)
  })
})
