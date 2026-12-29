import { it, expect } from 'vitest'
import { chatPeople, unreadOf, toggleLike, shouldPing } from './teamChat.js'
it('รายชื่อจากทะเบียนพนักงาน ไม่มีตัวเอง คนพ้นสภาพ หรือบัญชีที่ปิด', () => {
  const r = chatPeople([{ uid: 'a', firstName: 'มาลี', nickname: 'มา' }, { uid: 'me', firstName: 'ฉัน' }, { uid: 'x', firstName: 'ออก', status: 'inactive' }, { firstName: 'ไม่มีบัญชี' }], [{ uid: 'a', displayName: 'Malee', lastActive: 't' }, { uid: 'b', displayName: 'บี' }, { uid: 'x', displayName: 'ออก' }, { uid: 'c', active: false }], 'me')
  expect(r.map(p => p.uid).sort()).toEqual(['a', 'b'])
  expect(r.find(p => p.uid === 'a')).toMatchObject({ name: 'มา (มาลี)', lastActive: 't' })
})
it('ยังไม่อ่าน ถูกใจ และเตือน', () => {
  const now = Date.now(), at = m => new Date(now - m * 60000).toISOString()
  const rows = [{ channel: 'd', authorUid: 'a', createdAt: at(1) }, { channel: 'd', authorUid: 'me', createdAt: at(1) }, { channel: 'd', authorUid: 'a', createdAt: at(30) }, { channel: 'e', authorUid: 'a', createdAt: at(1) }]
  expect(unreadOf(rows, 'd', at(10), 'me')).toBe(1)
  expect(unreadOf(rows, 'd', undefined, 'me')).toBe(2)
  expect(toggleLike(undefined, 'me')).toEqual(['me']); expect(toggleLike(['me', 'a'], 'me')).toEqual(['a'])
  expect(shouldPing(rows, 'me', now)).toBe(false); expect(shouldPing([], 'me', now)).toBe(true)
})
