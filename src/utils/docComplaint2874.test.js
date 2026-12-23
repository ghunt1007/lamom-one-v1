// (v1.0.2874) 📢 ลูกค้าร้องเรียน: จากแชต/หนังสือ และจากที่พิมพ์เล่า
import { describe, it, expect } from 'vitest'
import { cleanComplaint, complaintRecord, complaintFollowup, complaintFromStory, openComplaintLine } from './docComplaint.js'
import { parseDocReply, customerNoteText } from './docReader.js'
import { parseLamiCommand, runLamiCommand } from './lamiCommands.js'

const T = '2026-12-23', c = { id: 'C1', firstName: 'วิภา', lastName: 'ใจดี', phone: '081-111-1111', assignedTo: 'บี', interestedModel: 'S07' }
describe('คำตอบ AI', () => {
  it('อ่านเรื่องร้องเรียนในแชต · ไม่มีเรื่อง = ไม่ใส่', () => {
    const r = parseDocReply(JSON.stringify({ category: 'chat_capture', chat: { complaint: { subject: 'รถมีรอย', detail: 'ประตูซ้าย', category: 'product (ตัวรถ)', urgent: 'ใช่' } }, customer: { name: 'วิภา' } }))
    expect(r.chat.complaint).toEqual({ subject: 'รถมีรอย', detail: 'ประตูซ้าย', category: 'product', urgent: true })
    expect(customerNoteText(r)).toContain('📢 ร้องเรียน (ด่วน): รถมีรอย · ปัญหารถ')
    for (const v of [null, '', 'ไม่มี', {}, { subject: '-' }, { subject: 'none' }, [], false, 3]) expect(cleanComplaint(v), JSON.stringify(v)).toBe(null)
    expect(cleanComplaint('ส่งมอบช้า')).toEqual({ subject: 'ส่งมอบช้า', detail: '', category: 'other', urgent: false })
  })
  it('แถวเรื่องร้องเรียน + ไม่เปิดซ้ำเรื่องที่ยังค้าง', () => {
    const v = { subject: 'รถมีรอย', detail: '', category: 'product', urgent: false }
    expect(complaintRecord(v, c, { today: T, booking: { model: 'S05', whitePlate: '1กก 1234' } })).toMatchObject({ custName: 'วิภา ใจดี', customerId: 'C1', vehicle: 'S05 1กก 1234', priority: 'high', status: 'open', openDate: T, assignedTo: 'บี' })
    expect(complaintRecord(v, c, { today: T, rows: [{ id: 'x', phone: '0811111111', category: 'product', status: 'open' }] })).toEqual({ dup: true, id: 'x' })
    expect(complaintRecord(v, c, { today: T, rows: [{ phone: '0811111111', category: 'product', status: 'closed' }, { customerId: 'C1', category: 'billing', status: 'open' }] }).subject).toBe('รถมีรอย')
    expect(complaintRecord(v, {}, {})).toBe(null)
    const fu = complaintFollowup(v, c, { today: T, reply: 'ขอโทษครับ' })
    expect(fu).toMatchObject({ dueDate: T, salesperson: 'บี', draft: 'ขอโทษครับ' })
    expect(complaintFollowup(v, c, { today: T, followups: [{ customerId: 'C1', status: 'pending', purpose: fu.purpose }] })).toBe(null)
  })
})
it('เตือนเรื่องที่ยังไม่ปิดในสรุปลูกค้า', () => {
  expect(openComplaintLine([{ customerId: 'C1', subject: 'รถมีรอย', status: 'open' }, { phone: '0811111111', subject: 'ช้า', status: 'investigating' }], c)).toMatch(/^🚨 มีเรื่องร้องเรียนค้าง 2 เรื่อง: รถมีรอย/)
  expect(openComplaintLine([{ customerId: 'C1', status: 'closed' }, { customerId: 'C2', phone: '', status: 'open' }], c)).toBe('')
})
describe('พิมพ์เล่า', () => {
  it('บอกเรื่องชัด = เปิดเรื่อง · บ่นลอยๆ = null', () => {
    expect(complaintFromStory('ร้องเรียนเรื่องรถมีรอยที่ประตู')).toMatchObject({ subject: 'รถมีรอยที่ประตู', category: 'product', urgent: false })
    expect(complaintFromStory('ไม่พอใจเรื่องส่งมอบช้า')).toMatchObject({ category: 'delivery' })
    expect(complaintFromStory('ขู่โพสต์เรื่องของแถมไม่ครบ')).toMatchObject({ category: 'billing', urgent: true })
    for (const s of ['ไม่พอใจ', 'บ่นว่าแพง', 'หายโกรธเรื่องรถแล้ว', 'ร้องเรียน', 'ขอลดอีก 5000']) expect(complaintFromStory(s), s).toBe(null)
  })
  it('LAMI: จดโน้ต + เปิดเรื่องร้องเรียน', async () => {
    const cmd = parseLamiCommand('วิภาร้องเรียนเรื่องรถมีรอยที่ประตู', [{ ...c, stage: 'delivered' }], T)[0]
    expect(cmd.kind).toBe('note')
    const made = []
    const msg = await runLamiCommand(cmd, { me: 'บี', db: { createDoc: async (col, d) => { made.push([col, d]); return 'n' }, listDocs: async () => [] } })
    expect(made.map(x => x[0])).toEqual(['customer_notes', 'complaints'])
    expect(made[1][1]).toMatchObject({ customerId: 'C1', subject: 'รถมีรอยที่ประตู', status: 'open' })
    expect(msg).toContain('เปิดเรื่องร้องเรียน')
  })
})
