import { describe, it, expect, vi, afterEach } from 'vitest'
import { ackReminderRows, ackReminderMessages, ackRemindHours } from '../src/utils/commandCenter.js'

const fsDoc = (id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/x/${id}`, fields } })
const S = v => ({ stringValue: v })
const M = o => ({ mapValue: { fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, S(v)])) } })

describe('ack reminder (v1.0.1733)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })
  const now = Date.parse('2026-12-05T05:00:00Z')
  const row = (h, dept = 'finance') => ({ dept, current: { label: 'รอผลไฟแนนซ์' }, b: { id: 'b', bookingNo: 'BK1', custName: 'สมชาย ใจดี', lastHandoff: h } })
  it('picks only pending manual handoffs older than N hours, still at that dept', () => {
    const at = h => new Date(now - h * 3600000).toISOString()
    const rows = [
      row({ dept: 'finance', at: at(5), by: 'เอ' }),
      row({ dept: 'finance', at: at(2) }),
      row({ dept: 'finance', at: at(5), ackAt: 'x' }),
      row({ dept: 'finance', at: at(5), remindAt: 'x' }),
      row({ dept: 'finance', at: at(5), auto: true }),
      row({ dept: 'stock', at: at(5) }),
      row({ dept: 'finance', at: at(100) }),
    ]
    const l = ackReminderRows(rows, { now, hours: 4 })
    expect(l).toHaveLength(1)
    expect(l[0].hoursAgo).toBe(5)
    expect(ackReminderRows(rows, { now, hours: 0 })).toEqual([])
    const [m] = ackReminderMessages(l)
    expect(m.title).toBe('⏰ ยังไม่มีคนรับเรื่อง: ฝ่ายการเงิน/ไฟแนนซ์ 1 ใบ')
    expect(m.body).toMatch(/BK1 สมชาย → รอผลไฟแนนซ์ · แจ้งไป 5 ชม\. โดย เอ/)
    expect(m.body).toMatch(/พิมพ์ "รับ BK1"/)
  })
  it('reads the hours setting', () => {
    expect(ackRemindHours({})).toBe(4)
    expect(ackRemindHours({ ackRemindHours: 0 })).toBe(0)
    expect(ackRemindHours({ ackRemindHours: '8' })).toBe(8)
    expect(ackRemindHours({ ackRemindHours: 999 })).toBe(4)
  })
  it('job reminds once and marks remindAt', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-05T05:03:00Z')) // 12:03 ไทย
    const calls = []
    const hand = { dept: 'finance', at: '2026-12-05T00:00:00Z', by: 'เอ', byUid: 'u9' }
    const bk = fsDoc('b1', { bookingNo: S('B1'), custName: S('สมชาย ใจดี'), phone: S('1'), model: S('S07'), price: { integerValue: '1' }, bookingDate: S('2026-12-01'), status: S('จองรอไฟแนนซ์'), finStatus: S('รอผล'), salesName: S('เอ'), lastHandoff: M(hand) })
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
      const body = opt.body ? JSON.parse(opt.body) : null
      calls.push({ url: String(url), body })
      const ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
      if (String(url).includes('/settings/command_sla')) return ok({ name: 'x', fields: {} })
      if (String(url).endsWith(':runQuery')) {
        const col = body.structuredQuery.from[0].collectionId
        if (col === 'bookings') return ok([bk])
        if (col === 'users') return ok([fsDoc('u1', { role: S('finance'), displayName: S('การเงิน') })])
        return ok([])
      }
      return ok({})
    }))
    const { runCcAckRemindJob } = await import('./daily-report.js')
    const r = await runCcAckRemindJob({ FIREBASE_PROJECT_ID: 'p' }, 'tok')
    expect(r).toMatchObject({ reminded: 1, notified: 2 })
    const commits = calls.filter(c => c.url.endsWith(':commit'))
    const bw = commits.find(c => c.body.writes[0].update.name.includes('/bookings/')).body.writes
    expect(bw[0].update.fields.lastHandoff.mapValue.fields.remindAt.stringValue).toBe('2026-12-05T05:03:00.000Z')
    expect(bw[0].update.fields.lastHandoff.mapValue.fields.by.stringValue).toBe('เอ')
  })
  it('skips outside the first 10 minutes of the hour', async () => {
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    const { runCcAckRemindJob } = await import('./daily-report.js')
    expect(await runCcAckRemindJob({ FIREBASE_PROJECT_ID: 'p' }, 'tok', new Date('2026-12-05T05:30:00Z'))).toBe(null)
    expect(await runCcAckRemindJob({ FIREBASE_PROJECT_ID: 'p' }, 'tok', new Date('2026-12-04T16:00:00Z'))).toBe(null)
    expect(f).not.toHaveBeenCalled()
  })
})
