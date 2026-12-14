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

// (v1.0.2345) แถบล่างมือถือแบบลอย: ทึบ (ไม่โปร่งจนตัวหนังสือหลังทะลุ) และปุ่ม ➕ เป็น SVG สีขาว
import { readFileSync as _rf } from 'node:fs'
describe('mobile floating bottom dock', () => {
  const css = _rf(new URL('./mobile.css', import.meta.url), 'utf8')
  const nav = _rf(new URL('../components/layout/BottomNav.js', import.meta.url), 'utf8')
  it('dock background is solid surface', () => { expect(css).toMatch(/\.bottom-nav \{[^}]*background: var\(--surface\);/) })
  it('plus button renders a white svg, not the grey emoji', () => { expect(nav).toMatch(/bottom-nav-plus[^`]*<svg[^`]*stroke="#fff"/) })
})

describe('mobile compact heroes (v1.0.2347)', () => {
  const css = _rf(new URL('./mobile.css', import.meta.url), 'utf8')
  const md = _rf(new URL('../pages/crm/MyDay.js', import.meta.url), 'utf8')
  it('dashboard toolbar wraps compare onto its own row on phones', () => { expect(css).toMatch(/\.dash-fx-hero \.dash-compare \{[^}]*flex: 1 1 100%/) })
  it('My Day hero has the md-fx-hero hook', () => { expect(md).toContain('fx-hero md-fx-hero') })
})
