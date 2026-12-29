import { describe, it, expect } from 'vitest'
import { runLeadNudge } from './leadNudge.js'
import { normalizeInboxAuto } from './inboxAuto.js'

const now = Date.parse('2026-12-30T04:00:00Z') // 11:00 ไทย
const lead = (x = {}) => ({ id: 'c1', firstName: 'ลีด', lastName: 'ทดสอบ', phone: '0811111111', autoLead: true, stage: 'lead', createdAt: new Date(now - 40 * 60000).toISOString(), assignedTo: 'วิภา ทดสอบ', ...x })
const base = (rows, extra = {}) => {
  const pushes = []
  return { pushes, deps: { now, listRecent: async () => rows, mark: async () => true, salesTargets: async () => [{ name: 'วิภา ทดสอบ', userId: 'U1' }, { name: 'อนันต์ ใจดี', userId: 'U2' }], pushLine: async (to, t) => { pushes.push([to, t]); return true }, ...extra } }
}

describe('v1.0.3418 ส่งต่อลีดทีมออนไลน์ที่ไม่มีใครติดต่อ', () => {
  it('ลีดจากคิวออนไลน์ → ส่งต่อคนถัดไป แจ้งทั้งสองคน', async () => {
    const { pushes, deps } = base([lead({ autoOnline: true })], { reassign: async () => 'อนันต์ ใจดี' })
    const out = await runLeadNudge(deps)
    expect(out.moved).toBe(1)
    expect(pushes.find(p => p[0] === 'U1')[1]).toContain('ส่งต่อให้ อนันต์ ใจดี')
    expect(pushes.find(p => p[0] === 'U2')[1]).toMatch(/^🔁 ส่งต่อมาให้คุณ \(วิภา ทดสอบ/)
  })
  it('ไม่ใช่ลีดจากคิว / เคยส่งต่อแล้ว / ปิดสวิตช์ → เตือนคนเดิมตามปกติ', async () => {
    for (const [row, reassign] of [[lead(), async () => 'อนันต์ ใจดี'], [lead({ autoOnline: true, onlineMovedFrom: 'x' }), async () => 'อนันต์ ใจดี'], [lead({ autoOnline: true }), null]]) {
      const { pushes, deps } = base([row], { reassign })
      const out = await runLeadNudge(deps)
      expect(out.moved).toBeUndefined()
      expect(pushes.map(p => p[0])).toEqual(['U1'])
    }
  })
  it('สวิตช์ค่าเริ่มต้นปิด', () => {
    expect(normalizeInboxAuto({}).onlineReassign).toBe(false)
    expect(normalizeInboxAuto({ onlineReassign: true }).onlineReassign).toBe(true)
  })
})
