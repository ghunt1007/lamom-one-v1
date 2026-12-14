import { describe, it, expect } from 'vitest'
import { friendlyError } from './store.js'

describe('friendlyError', () => {
  it('keeps the Thai head and replaces the English tail', () => {
    expect(friendlyError('❌ บันทึกไม่สำเร็จ: Missing or insufficient permissions.')).toBe('❌ บันทึกไม่สำเร็จ: ไม่มีสิทธิ์ทำรายการนี้ (ให้แอดมินเพิ่มสิทธิ์)')
    expect(friendlyError('ส่งไม่สำเร็จ: Failed to fetch')).toBe('ส่งไม่สำเร็จ: เชื่อมต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง')
    expect(friendlyError('⚠️ ตรวจสถานะไม่ได้: u.getIdToken is not a function')).toMatch(/^⚠️ ตรวจสถานะไม่ได้: การเข้าสู่ระบบหมดอายุ/)
  })
  it('bare English error → Thai only', () => {
    expect(friendlyError('FirebaseError: [code=unavailable]')).toBe('เชื่อมต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง')
  })
  it('leaves unknown/Thai messages alone', () => {
    expect(friendlyError('บันทึกไม่สำเร็จ: เบอร์ซ้ำกับลูกค้าเดิม')).toBe('บันทึกไม่สำเร็จ: เบอร์ซ้ำกับลูกค้าเดิม')
    expect(friendlyError('Sheet ID ไม่ถูกต้อง')).toBe('Sheet ID ไม่ถูกต้อง')
  })
})
