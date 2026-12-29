import { it, expect } from 'vitest'
import { shouldWarn, readFailText } from './readGuard.js'
it('เตือนเมื่อเน็ตหรือระบบพลาด ไม่เตือนเรื่องสิทธิ์และงานเบื้องหลัง', () => {
  expect(shouldWarn('bookings', { code: 'unavailable' })).toBe(true)
  expect(shouldWarn('bookings', new Error('x'))).toBe(true)
  expect(shouldWarn('bookings', { code: 'permission-denied' })).toBe(false)
  expect(shouldWarn('notifications', { code: 'unavailable' })).toBe(false)
})
it('บอกชื่อข้อมูลเป็นภาษาไทย', () => expect(readFailText(['bookings', 'vehicles'])).toBe('โหลดใบจอง สต็อกรถไม่สำเร็จ ตัวเลขในหน้านี้อาจไม่ครบ'))
