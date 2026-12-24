import { describe, it, expect } from 'vitest'
import { parseLastDocCmd, lineLastDoc } from '../../workers/lineDoc.js'
import { salesAlias as R } from './salesPhrase.js'

describe('v1.0.2950 สั่งเอกสารที่เพิ่งโยน ไม่ต้องรู้รหัส', () => {
  it('บันทึก / อ่านใหม่เป็น', () => {
    for (const q of ['บันทึกเอกสารเมื่อกี้เลย', 'บันทึกเอกสารล่าสุด', 'เอกสารเมื่อกี้บันทึกเลย']) expect(parseLastDocCmd(q), q).toEqual({ act: 'save', sure: true })
    for (const q of ['ใบเมื่อกี้คือใบจอง', 'เอกสารเมื่อกี้เป็นใบจอง', 'อ่านใหม่เป็นใบจอง']) expect(parseLastDocCmd(q), q).toMatchObject({ act: 'recat', cat: 'booking_form' })
    expect(parseLastDocCmd('เอกสารเมื่อกี้เป็นของมานะ')).toMatchObject({ act: 'to', q: 'มานะ' })
    expect(parseLastDocCmd('เอกสารเมื่อกี้บันทึกหรือยัง')).toEqual({ act: 'who' })
  })
  const run = (docs, cmd) => lineLastDoc({}, 't', cmd, { runQuery: async (e, t, col) => col === 'ai_documents' ? docs : [], now: '2026-12-24T03:00:00Z', today: '2026-12-24', decode: x => x, who: { userId: 'U', name: 'บี' } })
  const d = { id: 'd', code: 'abcde', lineUserId: 'U', title: 'สลิป', category: 'payment_slip', createdAt: '2026-12-24T02:55:00Z' }
  it('บันทึกแล้ว · หมดอายุ · ไม่มีเอกสาร', async () => {
    expect((await run([{ ...d, status: 'saved', savedTo: { customerName: 'วิภา' } }], { act: 'save', sure: true })).text).toMatch(/บันทึกไปแล้ว.*วิภา/)
    expect((await run([{ ...d, status: 'review', pending: null }], { act: 'save', sure: true })).text).toContain('หมดอายุ')
    expect((await run([], { act: 'recat', cat: 'booking_form', said: 'ใบจอง', sure: true })).text).toContain('ยังไม่มีเอกสาร')
  })
  it('ถามต่อจากเอกสาร', () => {
    expect(R('เอกสารนี้พูดถึงอะไร')).toBe('สรุปเอกสารล่าสุด')
    expect(R('แคมเปญที่เพิ่งโยนหมดเมื่อไหร่')).toBe('โปรที่โยนล่าสุด')
    expect(R('ค้นเอกสารคำว่า subsidy')).toBe('หาเอกสารเรื่องsubsidy')
  })
})
