import { describe, it, expect, vi } from 'vitest'
vi.mock('../../core/router.js', () => ({ navigate: () => {} }))
vi.mock('../../core/permissions.js', () => ({ getModuleForPath: () => null, hasModuleAccess: () => true, loadRolePermissions: async () => ({}) }))
import { bottomItemsFor } from './BottomNav.js'
describe('v1.0.1794 bottom nav ตามตำแหน่ง', () => {
  it('owner/finance ได้ปุ่มศูนย์บัญชาการ เซลส์ได้ลูกค้า', () => {
    expect(bottomItemsFor('owner').map(i => i.label)).toEqual(['งานวันนี้', 'ศูนย์', 'สร้างใหม่', 'จองรถ', 'เมนู'])
    expect(bottomItemsFor('finance')[1].path).toBe('/crm/command')
    expect(bottomItemsFor('sales')[1].path).toBe('/crm/customers')
  })
})

import { isTypingTarget } from './BottomNav.js'
describe('isTypingTarget (ซ่อนแถบล่างตอนพิมพ์)', () => {
  const el = (tag, attrs = {}) => ({ tagName: tag, readOnly: !!attrs.readOnly, isContentEditable: false, getAttribute: k => attrs[k] ?? null })
  it('ช่องข้อความ/ค้นหา/textarea = กำลังพิมพ์', () => {
    expect(isTypingTarget(el('INPUT'))).toBe(true)
    expect(isTypingTarget(el('INPUT', { type: 'search' }))).toBe(true)
    expect(isTypingTarget(el('TEXTAREA'))).toBe(true)
  })
  it('ปุ่ม/checkbox/วันที่/อ่านอย่างเดียว ไม่นับ', () => {
    expect(isTypingTarget(el('INPUT', { type: 'checkbox' }))).toBe(false)
    expect(isTypingTarget(el('INPUT', { type: 'date' }))).toBe(false)
    expect(isTypingTarget(el('INPUT', { readOnly: true }))).toBe(false)
    expect(isTypingTarget(el('BUTTON'))).toBe(false)
    expect(isTypingTarget(null)).toBe(false)
  })
})

import { keyboardInset } from './BottomNav.js'
describe('keyboardInset', () => {
  it('only counts a real keyboard (> 120px)', () => {
    expect(keyboardInset(844, 844)).toBe(0)
    expect(keyboardInset(844, 780)).toBe(0) // แถบที่อยู่ของเบราว์เซอร์ ไม่ใช่คีย์บอร์ด
    expect(keyboardInset(844, 500)).toBe(344)
  })
})
