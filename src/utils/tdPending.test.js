import { describe, it, expect } from 'vitest'
import { parseOpsSpec, tdPendingAnswer } from './opsQuestions.js'
describe('test drives without result (v1.0.1867)', () => {
  it('routes', () => {
    expect(parseOpsSpec('ทดลองขับที่ยังไม่บันทึกผล')).toMatchObject({ kind: 'tdpending' })
    expect(parseOpsSpec('ใครยังไม่ใส่ผลทดลองขับบ้าง')).toMatchObject({ kind: 'tdpending' })
    expect(parseOpsSpec('ลูกค้าคนไหนยังไม่ได้ทดลองขับ')?.kind).toBe('notd')
  })
  it('answers', () => {
    const rows = [{ customerName: 'วิภา', date: '2026-12-05', time: '14:00', status: 'scheduled', staff: 'เอ' }, { customerName: 'บี', date: '2026-12-05', status: 'done', result: 'maybe' }, { customerName: 'ซี', date: '2026-12-08', status: 'scheduled' }]
    const a = tdPendingAnswer(rows, { today: '2026-12-06' })
    expect(a.n).toBe(1)
    expect(a.text).toContain('• วิภา · 05/12/2569 14:00 · เอ')
    expect(tdPendingAnswer([], { today: '2026-12-06' }).n).toBe(0)
  })
})

import { OPS_LINKS } from './opsQuestions.js'
describe('ops links (v1.0.1881)', () => {
  it('new kinds have a page button', () => {
    for (const k of ['tdpending', 'otsum', 'myleave', 'myreq']) expect(OPS_LINKS[k]?.path).toMatch(/^\//)
  })
})

describe('LAMI test-drive result command (v1.0.1882)', () => {
  it('routes', () => {
    expect(parseOpsSpec('ผลทดลองขับ วิภา สนใจมาก ชอบช่วงล่าง')).toEqual({ kind: 'tdresultcmd', q: 'วิภา', result: 'interested', status: 'done', note: 'ชอบช่วงล่าง' })
    expect(parseOpsSpec('ทดลองขับที่ยังไม่บันทึกผล')).toMatchObject({ kind: 'tdpending' })
  })
})
