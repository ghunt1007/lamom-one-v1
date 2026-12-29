import { expect, test } from 'vitest'
import { isOwnRequest } from './ownRequest.js'
test('รู้ว่าเป็นคำขอของตัวเองจากชื่อหรือบัญชี และไม่จับคนที่ไม่ระบุชื่อ', () => {
  const me = { name: 'วิภา ใจดี', uid: 'u1' }
  expect(isOwnRequest('วิภา ใจดี ', '', me)).toBe(true)
  expect(isOwnRequest('ชื่อเล่น', 'u1', me)).toBe(true)
  expect(isOwnRequest('กมล', 'u2', me)).toBe(false)
  expect(isOwnRequest('', '', { name: '', uid: '' })).toBe(false)
})
