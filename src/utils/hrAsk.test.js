import { describe, it, expect } from 'vitest'
import { isTaxDueAsk, taxDueText, isAnnualLeftAsk, annualLeftText } from './hrAsk.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('isTaxDueAsk', () => {
  it.each(['ต้องยื่นภาษีอะไรบ้าง', 'กำหนดยื่นภาษี', 'ภงด1 ยื่นวันไหน', 'สปส ต้องยื่นเมื่อไหร่ครับ', 'ยื่นประกันสังคมวันไหน', 'ภ.พ.30 ยื่นวันที่เท่าไหร่', 'ใกล้กำหนดยื่น'])('%s', q => expect(isTaxDueAsk(q)).toBe(true))
  it.each(['ลูกค้ายื่นภาษีรถยัง', 'ภาษีรถหมดเมื่อไหร่', 'ประกันภัยหมดวันไหน', 'ขอลาป่วย'])('ไม่ใช่: %s', q => expect(isTaxDueAsk(q)).toBe(false))
  it('คำตอบ', () => {
    const t = taxDueText('2026-12-25', ['pp30-2026-12'])
    expect(t).toContain('ภ.ง.ด.1 เงินเดือน ธ.ค. 2569 — 07/01/2570 (ออนไลน์ถึง 15/01/2570)')
    expect(t).not.toContain('ภ.พ.30 ภาษีมูลค่าเพิ่ม ธ.ค.')
  })
})

describe('isAnnualLeftAsk', () => {
  it.each(['ใครยังเหลือพักร้อน', 'ใครเหลือวันพักร้อนบ้าง', 'พักร้อนเหลือใครบ้าง', 'พนักงานคนไหนยังไม่ใช้พักร้อน'])('%s', q => expect(isAnnualLeftAsk(q)).toBe(true))
  it.each(['เหลือวันลากี่วัน', 'ขอลาพักร้อน พรุ่งนี้', 'ใครลาวันนี้'])('ไม่ใช่: %s', q => expect(isAnnualLeftAsk(q)).toBe(false))
  it('คำตอบ', () => {
    const staff = [{ firstName: 'เอ', lastName: 'บี', startDate: '2020-01-01' }, { firstName: 'ซี', startDate: '2026-06-01' }, { firstName: 'ดี', startDate: '2019-01-01', status: 'inactive' }]
    const leaves = [{ staff: 'เอ บี', type: 'annual', status: 'approved', from: '2026-05-04', to: '2026-05-05', days: 2 }]
    const t = annualLeftText({ staff, leaves, policy: { annualCarryMax: 3 }, today: '2026-12-25' })
    expect(t).toContain('ยังเหลือพักร้อนปี 2569: 1 คน · อีก 6 วันสิ้นปี')
    expect(t).toContain('• เอ บี เหลือ 7 จาก 9 วัน (ยกไปได้ 3)')
  })
})

describe('ต่อเข้า LINE และ LAMI', () => {
  it('LINE', () => {
    expect(parseLineCommand('ต้องยื่นภาษีอะไรบ้าง')).toEqual({ type: 'taxdue' })
    expect(parseLineCommand('ใครยังเหลือพักร้อน')).toEqual({ type: 'annualleft' })
    expect(parseLineCommand('เหลือวันลากี่วัน')).toEqual({ type: 'myleave' })
  })
  it('LAMI', () => {
    expect(parseOpsSpec('ต้องยื่นภาษีอะไรบ้าง')).toEqual({ kind: 'taxdue' })
    expect(parseOpsSpec('ใครยังเหลือพักร้อน')).toEqual({ kind: 'annualleft' })
  })
})

import { isHrDueAsk, hrDueText } from './hrAsk.js'
describe('hrdue (v1.0.3017)', () => {
  it('phrases', () => {
    for (const t of ['งาน HR ที่ต้องทำ', 'มีงานฝ่ายบุคคลค้างอะไรบ้าง', 'ใครต้องแจ้งประกันสังคม', 'ใครยังไม่ได้แจ้งเข้าประกันสังคมบ้าง', 'ใครใกล้ครบทดลองงาน', 'มีใครครบโปรบ้างครับ']) expect(isHrDueAsk(t)).toBe(true)
    for (const t of ['ประกันสังคมยื่นวันไหน', 'ใครยังเหลือพักร้อน', 'แจ้งประกันสังคมยังไง']) expect(isHrDueAsk(t)).toBe(false)
    expect(parseLineCommand('ใครต้องแจ้งประกันสังคม')).toEqual({ type: 'hrdue' })
    expect(parseOpsSpec('ใครใกล้ครบทดลองงาน')).toEqual({ kind: 'hrdue' })
  })
  it('text', () => {
    const t = hrDueText({ staff: [{ id: 'a', firstName: 'ใหม่', startDate: '2026-12-10' }, { id: 'b', firstName: 'โปร', status: 'probation', startDate: '2026-09-01' }], offboard: [{ id: 'o', name: 'ออก', lastDay: '2026-12-20' }], today: '2026-12-25' })
    expect(t).toContain('แจ้งเข้า สปส.1-03 ใหม่ — ภายใน 09/01/2570')
    expect(t).toContain('แจ้งออก สปส.6-09 ออก — ภายใน 15/01/2570')
    expect(t).toContain('โปร — ครบ 120 วัน 29/12/2569 (เลยเวลาบอกล่วงหน้าแล้ว)')
    expect(hrDueText({ today: '2026-12-25' })).toMatch(/^✅/)
  })
})

describe('hrDueText with payday', () => {
  it('lists unpaid payroll first', async () => {
    const { hrDueText } = await import('./hrAsk.js')
    const t = hrDueText({ staff: [], offboard: [], today: '2026-12-29', payDue: { month: '2026-12', date: '2026-12-31', daysLeft: 2, unpaid: ['เอ', 'บี'] } })
    expect(t).toContain('ยังไม่กดจ่าย 2 คน')
    expect(t).toContain('เอ, บี')
    expect(hrDueText({ staff: [], offboard: [], today: '2026-12-29' })).toMatch(/^✅/)
  })
})
