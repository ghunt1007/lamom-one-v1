import { describe, it, expect } from 'vitest'
import { colLabel, labelInText } from './collectionLabels.js'
describe('collection labels', () => {
  it('maps known collections, keeps unknown', () => {
    expect(colLabel('customers')).toBe('ลูกค้า')
    expect(colLabel('foo_bar')).toBe('foo_bar')
  })
  it('replaces names inside sentences only when known', () => {
    expect(labelInText('สร้างข้อมูลใหม่ใน whitelabel_settings')).toBe('สร้างข้อมูลใหม่ใน ตั้งค่าแบรนด์แอป')
    expect(labelInText('แก้ bookings abc123')).toBe('แก้ ใบจอง abc123')
    expect(labelInText('Firestore error')).toBe('Firestore error')
  })
})

it('ข้อมูลทุกชนิดที่แอปสร้างมีชื่อไทย (บันทึกกิจกรรมไม่ขึ้นชื่ออังกฤษ)', async () => {
  const fs = await import('node:fs'), path = await import('node:path'), cols = new Set()
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(f => { const p = path.join(d, f.name)
    if (f.isDirectory()) walk(p)
    else if (/\.js$/.test(f.name) && !/test|changelog/i.test(f.name)) for (const m of fs.readFileSync(p, 'utf8').matchAll(/createDoc\('([a-z_0-9]+)'/g)) cols.add(m[1]) })
  walk('src')
  expect([...cols].filter(c => colLabel(c) === c)).toEqual([])
})
