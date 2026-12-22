import { describe, it, expect } from 'vitest'
import { isOwedQuestion, owedAnswer, parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.2733 owed items question', () => {
  it('detects owed questions only', () => {
    for (const q of ['ใครค้างของ', 'ของค้างส่งลูกค้ามีอะไรบ้าง', 'ลูกค้าคนไหนยังไม่ได้ส่งของ', 'ค้างของแถมใครบ้าง']) expect(isOwedQuestion(q), q).toBe(true)
    for (const q of ['ของในสต็อกค้างอะไร', 'อะไหล่ค้างส่ง', 'ฟิล์มราคาเท่าไหร่']) expect(isOwedQuestion(q), q).toBe(false)
    expect(parseOpsSpec('ใครค้างของ')?.kind).toBe('owed')
  })
  it('lists pending owed follow-ups, late first', () => {
    const fus = [
      { customerName: 'วิภา', purpose: 'ส่งของค้าง', note: '🧾 นัดส่งของค้างหลังรับรถ: ฟิล์ม, พรม', dueDate: '2026-12-20', status: 'pending', salesperson: 'เอ', vehicleModel: 'S07' },
      { customerName: 'ต้น', purpose: 'ส่งของค้าง', note: '🧾 นัดส่งของค้างหลังรับรถ: กรอบป้าย', dueDate: '2026-12-25', status: 'pending' },
      { customerName: 'x', purpose: 'ส่งของค้าง', dueDate: '2026-12-21', status: 'done' },
      { customerName: 'y', purpose: 'ตอบแชต', dueDate: '2026-12-21', status: 'pending' },
    ]
    const r = owedAnswer(fus, { today: '2026-12-22' })
    expect(r.n).toBe(2)
    expect(r.text).toContain('ของค้างส่งลูกค้า 2 ราย (เลยนัด 1)')
    expect(r.text).toContain('• วิภา · S07 · ฟิล์ม, พรม · ⚠️ นัด 20/12/2569 · 👤 เอ')
    expect(owedAnswer([], { today: '2026-12-22' }).n).toBe(0)
  })
  it('LINE routes to ops owed', () => {
    const c = parseLineCommand('ใครค้างของ')
    expect(c).toMatchObject({ type: 'ops', kind: 'owed' })
  })
})
