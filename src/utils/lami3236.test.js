import { describe, it, expect } from 'vitest'
import { meetingAsk, meetingsAnswer, parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.3236 ประชุมครั้งหน้า', () => {
  it('จับคำถาม ไม่จับคำสั่ง/สรุปประชุม', () => {
    expect(parseOpsSpec('ประชุมครั้งหน้าวันไหน')).toEqual({ kind: 'meetings' })
    expect(parseLineCommand('พรุ่งนี้มีประชุมไหม')).toMatchObject({ type: 'ops', kind: 'meetings', spec: { day: 'tomorrow' } })
    for (const q of ['สรุปประชุมล่าสุด', 'นัดประชุมพรุ่งนี้ 9 โมง', 'ประชุมเช้า']) expect(meetingAsk(q), q).toBeNull()
  })
  it('ตอบจากปฏิทิน เฉพาะนัดประชุมที่ยังไม่ผ่าน', () => {
    const ev = [{ type: 'meeting', date: '2026-12-28', time: '09:00', title: 'ประชุมทีมขาย' }, { type: 'meeting', date: '2026-12-01', title: 'เก่า' }, { type: 'customer', date: '2026-12-27', title: 'นัดลูกค้า' }]
    const r = meetingsAnswer(ev, { today: '2026-12-26' })
    expect(r.n).toBe(1)
    expect(r.text).toContain('28/12/2569 09:00 — ประชุมทีมขาย')
    expect(meetingsAnswer(ev, { today: '2026-12-26', day: 'tomorrow' }).text).toContain('พรุ่งนี้ไม่มี')
  })
})
