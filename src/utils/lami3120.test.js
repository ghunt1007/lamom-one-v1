// (v1.0.3120) โพสต์/โฆษณาไหนได้ลีดเยอะสุด · เอกสารลูกค้าที่ยังไม่ครบ · เอกสารที่อัปโหลดวันนี้
import { describe, it, expect } from 'vitest'
import { parseOpsSpec, adLeadsAnswer } from './opsQuestions.js'
import { docAskSpec } from './docAsk.js'

describe('adleads', () => {
  it('parses post/ad lead questions', () => {
    expect(parseOpsSpec('โพสต์ไหนได้ลีดเยอะสุด')).toEqual({ kind: 'adleads', period: '90d' })
    expect(parseOpsSpec('แอดไหนได้ลูกค้าเยอะสุด')?.kind).toBe('adleads')
    expect(parseOpsSpec('ลีดจากโฆษณาเดือนนี้กี่คน')).toEqual({ kind: 'adleads', period: 'month' })
    expect(parseOpsSpec('ค่าโฆษณาเดือนนี้')?.kind).not.toBe('adleads')
  })
  it('groups by ad name and counts bookings', () => {
    const c = [
      { name: 'ก', fbAdName: 'S07 ผ่อนสบาย', createdAt: '2026-12-20', bookingId: 'b1' },
      { name: 'ข', fbAdName: 'S07 ผ่อนสบาย', createdAt: '2026-12-21' },
      { name: 'ค', utmCampaign: 'line-dec', createdAt: '2026-12-22' },
      { name: 'ง', createdAt: '2026-12-22' },
      { name: 'จ', fbAdName: 'เก่า', createdAt: '2026-01-01' },
    ]
    const r = adLeadsAnswer(c, { today: '2026-12-25' })
    expect(r.n).toBe(3)
    expect(r.text).toContain('1. 📘 S07 ผ่อนสบาย — ลีด 2 · จองแล้ว 1')
    expect(r.text).toContain('🔗 line-dec')
    expect(r.text).not.toContain('เก่า')
    expect(adLeadsAnswer([{ name: 'ง', createdAt: '2026-12-22' }], { today: '2026-12-25' }).n).toBe(0)
  })
})

describe('doc asks', () => {
  it('customer documents incomplete', () => {
    expect(docAskSpec('เอกสารลูกค้าที่ยังไม่ครบ')).toEqual({ kind: 'findocswho' })
    expect(docAskSpec('เอกสารของลูกค้าคนไหนยังขาด')).toEqual({ kind: 'findocswho' })
  })
  it('documents uploaded today / yesterday', () => {
    expect(docAskSpec('เอกสารที่อัปโหลดวันนี้')).toEqual({ kind: 'docask', mode: 'list', day: 'today' })
    expect(docAskSpec('เอกสารเมื่อวานมีอะไรบ้าง')).toEqual({ kind: 'docask', mode: 'list', day: 'yesterday' })
    expect(docAskSpec('ไฟล์ที่ส่งเข้ามาสัปดาห์นี้')).toEqual({ kind: 'docask', mode: 'list', day: 'week' })
  })
})

// (v1.0.3121)
import { noteSearchAnswer, noteSearchTerm } from './opsQuestions.js'
import { giftPrepAsk } from './giftPrep.js'
describe('v1.0.3121 phrasing', () => {
  it('hesitant / next-year customers search notes with several words', () => {
    expect(noteSearchTerm('ใครบ้างที่ยังลังเล')).toContain('ขอคิด')
    expect(noteSearchTerm('ลูกค้าที่จะซื้อปีหน้า')).toBe('ปีหน้า')
    const r = noteSearchAnswer({ customers: [{ id: 'a', name: 'ก', notes: 'ลูกค้าขอคิดก่อน' }, { id: 'b', name: 'ข', notes: 'จองแน่' }], term: noteSearchTerm('ใครยังลังเล') })
    expect(r.n).toBe(1)
    expect(r.text).toContain('ลังเล/ขอคิด')
  })
  it('film / accessory install lists', () => {
    expect(giftPrepAsk('ลูกค้าที่ต้องติดฟิล์ม')).toEqual({ item: 'ฟิล์ม' })
    expect(giftPrepAsk('ลูกค้ารอติดตั้งอุปกรณ์')).toEqual({})
    expect(giftPrepAsk('มาลีต้องเตรียมของแถมอะไร')).toBe(null)
  })
  it('who paid a deposit today = bookings today', () => {
    expect(parseOpsSpec('ใครจ่ายมัดจำแล้ววันนี้')).toEqual({ kind: 'bookday', day: 'today' })
  })
})
