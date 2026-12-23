// (v1.0.2876) สมุด/ตารางติดตามลูกค้าหลายคน → จดลงแฟ้ม + นัด
import { describe, it, expect } from 'vitest'
import { parseDocReply, leadRowsFromDoc, docReaderPrompt } from './docReader.js'
import { followLogPlan, followLogNote, followLogTask, followLogLines } from './docFollowLog.js'

const T = '2026-12-23'
const C = [
  { id: 'a', firstName: 'วิภา', lastName: 'ใจดี', phone: '081-111-1111', assignedTo: 'บี', interestedModel: 'S07' },
  { id: 'b', firstName: 'สมชาย', lastName: 'ก', phone: '0822222222', assignedTo: 'ซี' },
  { id: 'd', firstName: 'นิด', lastName: 'ข', phone: '0833333333', assignedTo: 'บี' }, { id: 'e', firstName: 'นิด', lastName: 'ค', phone: '0844444444', assignedTo: 'บี' },
]
const leads = [
  { name: 'วิภา', phone: '', note: 'ขอคุยกับสามีก่อน', next: '2026-12-25', nextTime: '14:00' },
  { name: 'สมชาย ก', phone: '0822222222', note: 'รอโบนัส' },
  { name: 'นิด', phone: '', note: 'สนใจ' }, { name: 'ใหม่ มาก', phone: '0899999999', note: 'ถามราคา', next: '2026-12-26' },
  { name: 'วิภา ใจดี', phone: '0811111111', note: 'ถามสีขาว' },
]
describe('สมุดติดตามลูกค้า', () => {
  it('อ่านผลคุย + วันนัด', () => {
    const r = parseDocReply(JSON.stringify({ category: 'lead_list', title: 'x', leads: [{ name: 'คุณวิภา', note: 'ขอคิดดู', next: '25/12/2569', nextTime: '14.00 น.' }, { name: 'ไม่มีอะไรเลย' }, { name: 'มานี', phone: '0811112222' }] }))
    expect(r.leads).toHaveLength(2)
    expect(r.leads[0]).toMatchObject({ name: 'วิภา', next: '2026-12-25', nextTime: '14:00' })
    expect(leadRowsFromDoc(r)).toHaveLength(1) // ไม่มีเบอร์ = ไม่เพิ่มเป็นลีด
    expect(docReaderPrompt({ today: T })).toContain('nextTime')
  })
  it('จับคู่คนที่มีอยู่แล้ว · ของเซลส์คนอื่นไม่แตะ · ชื่อซ้ำไม่เดา', () => {
    const p = followLogPlan(leads, C, { today: T, can: c => c.assignedTo === 'บี' })
    expect(p.hits.map(h => h.c.id)).toEqual(['a'])
    expect(p.hits[0]).toMatchObject({ note: 'ขอคุยกับสามีก่อน · ถามสีขาว', next: '2026-12-25' })
    expect(p.locked).toEqual(['สมชาย ก']); expect(p.unknown).toEqual(['นิด'])
    expect(followLogLines(p).join('\n')).toMatch(/มีในระบบแล้ว 1 คน[\s\S]*25\/12\/2569 14:00 น\.[\s\S]*ไม่เจอ: นิด/)
    expect(followLogNote(p.hits[0])).toContain('ขอคุยกับสามี')
  })
  it('นัดตามวันที่เขียน · ผ่านแล้ว/ซ้ำ = ไม่นัด', () => {
    const h = followLogPlan(leads, C, { today: T }).hits[0]
    expect(followLogTask(h, { today: T })).toMatchObject({ customerId: 'a', dueDate: '2026-12-25', time: '14:00', salesperson: 'บี', status: 'pending' })
    expect(followLogTask(h, { today: T, followups: [{ customerId: 'a', status: 'pending', dueDate: '2026-12-25' }] })).toBe(null)
    expect(followLogTask({ ...h, next: '2026-12-01' }, { today: T })).toBe(null)
  })
  it('เบอร์ในแถวไม่ตรงใคร = ไม่จับจากชื่อ', () => expect(followLogPlan([{ name: 'วิภา', phone: '0800000000', note: 'x' }], C, { today: T }).hits).toEqual([]))
})

import { leadTableFromText } from './leadTable.js'
import { sheetsToText } from './docReader.js'
describe('รายชื่อยาวจาก Excel/CSV', () => {
  const rows = n => Array.from({ length: n }, (_, i) => ['คุณลูกค้า' + i + ' ทดสอบ', '08' + String(10000000 + i), 'S07', i % 2 ? 'รอโบนัส' : '', i === 0 ? new Date('2026-12-28T00:00:00Z') : ''])
  it('Excel 120 คน = ครบ 120 (AI ตอบได้แค่ 50)', () => {
    const t = leadTableFromText(sheetsToText([{ name: 'A', rows: [['รายชื่อผู้สนใจ'], ['ชื่อ-นามสกุล', 'เบอร์โทร', 'รุ่นที่สนใจ', 'ผลการติดตาม', 'นัดครั้งหน้า'], ...rows(120)] }]), { fileName: 'ลีด.xlsx' })
    expect(t.leads).toHaveLength(120)
    const r = parseDocReply(JSON.stringify(t))
    expect(r.leads).toHaveLength(120)
    expect(r.leads[0]).toMatchObject({ name: 'ลูกค้า0 ทดสอบ', phone: '0810000000', model: 'S07', next: '2026-12-28' })
    expect(r.title).toBe('รายชื่อลูกค้า 120 คน (ลีด)')
  })
  it('CSV มีเครื่องหมายคำพูด', () => {
    const t = leadTableFromText('ชื่อ,นามสกุล,เบอร์,หมายเหตุ\n' + Array.from({ length: 45 }, (_, i) => `ก${i},ข,08${10000000 + i},"งบ 800,000 ""ด่วน"""`).join('\n'))
    expect(t.leads).toHaveLength(45); expect(t.leads[3]).toMatchObject({ name: 'ก3 ข', note: 'งบ 800,000 "ด่วน"' })
  })
  it('ตารางสั้น / ตารางใบจอง-ส่งมอบ / ไม่มีหัว = ให้ AI อ่านเหมือนเดิม', () => {
    const txt = (h, n) => sheetsToText([{ name: 'A', rows: [h, ...rows(n)] }])
    expect(leadTableFromText(txt(['ชื่อ', 'เบอร์'], 20))).toBe(null)
    expect(leadTableFromText(txt(['ชื่อลูกค้า', 'เบอร์', 'รุ่น', 'เลขใบจอง'], 80))).toBe(null)
    expect(leadTableFromText(txt(['รุ่น', 'ราคา'], 80))).toBe(null)
    expect(leadTableFromText('สวัสดี\n'.repeat(100))).toBe(null)
  })
})
