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
