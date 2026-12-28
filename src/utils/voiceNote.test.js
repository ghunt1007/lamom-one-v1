import { describe, it, expect } from 'vitest'
import { noteCustomer, visibleNotes, voiceResult } from './voiceNote.js'
const C = [{ id: '1', firstName: 'มาลี', lastName: 'ใจงาม' }, { id: '2', firstName: 'เอก' }, { id: '3', firstName: 'เอก' }]
describe('บันทึกเสียงลูกค้า', () => {
  it('จับคู่ลูกค้าเฉพาะที่แน่ใจ', () => { expect(noteCustomer({ customer: 'คุณมาลี ใจงาม' }, C)?.id).toBe('1'); expect(noteCustomer({ customer: 'เอก' }, C)).toBeNull(); expect(noteCustomer({ customerId: '3' }, C)?.id).toBe('3') })
  it('เซลส์ไม่เห็นบันทึกของลูกค้าคนอื่น', () => { const N = [{ id: 'a', by: 'ก', customer: 'x' }, { id: 'b', customer: 'มาลี ใจงาม' }, { id: 'c', customer: 'y' }]; expect(visibleNotes(N, C, { me: 'ก' }).map(n => n.id)).toEqual(['a', 'b']); expect(visibleNotes(N, C, { boss: true })).toHaveLength(3) })
  it('AI ฟังไม่ออก = ไม่มีสรุป', () => { expect(voiceResult({ summary: 'ฟังไฟล์เสียงไม่ออก หรือไม่ใช่' })).toBeNull(); expect(voiceResult({ demo: true, summary: 'x' })).toBeNull(); expect(voiceResult({ summary: 'สนใจ S07', sentiment: 'hot', followUps: [' ส่งราคา '] })).toMatchObject({ followUps: ['ส่งราคา'], sentiment: 'hot' }) })
})
