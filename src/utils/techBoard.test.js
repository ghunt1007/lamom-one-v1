import { describe, it, expect } from 'vitest'
import { techBoard } from './techBoard.js'
const D = '2026-12-29' // อังคาร
const S = (id, firstName, x = {}) => ({ id, firstName, lastName: 'ช่างดี', dept: 'บริการ', position: 'ช่าง', ...x })
describe('ตารางงานช่าง', () => {
  const staff = [S('1', 'ต้น', { nickname: 'โต้ง' }), S('2', 'บอย'), S('3', 'นก', { weeklyOff: [2] }), S('4', 'เอ', { status: 'inactive' }), { id: '5', firstName: 'ขาย', dept: 'ขาย' }]
  const jobs = [{ id: 'a', techName: 'โต้ง', status: 'inprogress' }, { id: 'b', techName: '', status: 'waiting' }, { id: 'c', techName: 'ต้น ช่างดี', status: 'done' }, { id: 'd', techName: 'ช่างนอก สมศักดิ์', status: 'qc' }, { id: 'e', techName: 'นก ช่างดี', status: 'waiting_parts' }, { id: 'f', techName: 'บอย', status: 'cancelled' }]
  const b = techBoard({ staff, jobs, appts: [{ id: 'x', date: D, time: '10:00', tech: '', status: 'scheduled' }, { id: 'y', date: D, tech: 'บอย', status: 'cancelled' }], leaves: [], day: D })
  it('จับชื่อเล่นกับทะเบียนพนักงาน และไม่ทำงานของช่างนอกหาย', () => {
    expect(b.list.find(p => p.name === 'ต้น ช่างดี').jobs.map(j => j.id)).toEqual(['a'])
    expect(b.list.find(p => /สมศักดิ์/.test(p.name)).jobs).toHaveLength(1)
    expect(b.none.jobs.map(j => j.id)).toEqual(['b']); expect(b.none.appts).toHaveLength(1)
  })
  it('ว่าง = มาทำงานและไม่มีงานค้าง · หยุดแต่มีงานค้าง = ต้องหาคนแทน', () => {
    expect(b.free.map(p => p.name)).toEqual(['บอย ช่างดี']); expect(b.covered.map(p => p.name)).toEqual(['นก ช่างดี'])
    expect(b.list.some(p => /เอ|ขาย/.test(p.name))).toBe(false)
  })
  it('ลาที่อนุมัติแล้ว = ไม่อยู่', () => {
    const r = techBoard({ staff, jobs: [], leaves: [{ staff: 'บอย ช่างดี', status: 'approved', from: D, to: D }], day: D })
    expect(r.list.find(p => p.name === 'บอย ช่างดี').shift).toBe('leave')
  })
})
