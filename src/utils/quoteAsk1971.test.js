import { describe, it, expect } from 'vitest'
import { parseQuoteSpec, quoteOutcomeText, maybeQuoteQuestion } from './quoteQuestions.js'
import { parseOpsSpec } from './opsQuestions.js'

describe('v1.0.1971 quote phrasing', () => {
  it('count questions', () => {
    expect(parseQuoteSpec('เดือนนี้ออกใบเสนอกี่ใบ')).toMatchObject({ focus: 'outcome', month: true })
    expect(maybeQuoteQuestion('ออกใบเสนอ วิภา S07')).toBe(false)
  })
  it('agreed / rejected', () => {
    expect(parseQuoteSpec('ลูกค้าคนไหนตกลงแล้ว')).toEqual({ focus: 'book' })
    expect(parseQuoteSpec('ใครตกลงแล้วบ้างครับ')).toEqual({ focus: 'book' })
    expect(parseQuoteSpec('ใบเสนอที่ลูกค้าไม่เอา')).toMatchObject({ focus: 'outcome' })
    expect(parseQuoteSpec('ใบเสนอ วิภา ไม่เอา')).toBe(null)
  })
  it('close rate', () => {
    expect(parseOpsSpec('ปิดการขายได้กี่%')).toMatchObject({ kind: 'closerate' })
  })
  it('month outcome text', () => {
    const qs = [{ status: 'accepted', createdDate: '2026-12-02' }, { status: 'rejected', createdDate: '2026-12-03', rejectReason: 'ราคาสูงไป' }, { status: 'sent', createdDate: '2026-11-20' }]
    const t = quoteOutcomeText(qs, '2026-12-06', { month: true })
    expect(t).toContain('ผลใบเสนอราคา เดือนนี้: ออก 2 ใบ')
    expect(quoteOutcomeText([], '2026-12-06', { month: true })).toBe('📄 ยังไม่มีใบเสนอราคาในเดือนนี้')
  })
})

import { parseQuoteNameOnly } from './quoteResultCmd.js'
describe('v1.0.1972 more phrasing', () => {
  it('name with ของ no space', () => {
    expect(parseQuoteNameOnly('ใบเสนอราคาของสมชาย')).toMatchObject({ act: 'show', q: 'สมชาย' })
    expect(parseQuoteNameOnly('ใบเสนอคุณวิภา')).toMatchObject({ act: 'show', q: 'วิภา' })
    expect(parseQuoteNameOnly('ใบเสนอราคาค้าง')).toBe(null)
  })
  it('thinking + month total', () => {
    expect(parseQuoteSpec('ใครยังคิดอยู่บ้าง')).toEqual({ focus: 'waiting' })
    expect(parseQuoteSpec('ลูกค้าที่ขอคิดดูก่อน')).toEqual({ focus: 'waiting' })
    expect(parseQuoteSpec('ยอดใบเสนอเดือนนี้')).toMatchObject({ focus: 'outcome', month: true })
  })
})

import { quoteStats, quoteBriefText } from './quoteQuestions.js'
describe('v1.0.1974 expired quotes', () => {
  const quotes = [{ status: 'sent', customerName: 'วิภา', validUntil: '2026-12-01', createdDate: '2026-11-20' }, { status: 'sent', customerName: 'สมชาย', validUntil: '2026-12-20', createdDate: '2026-12-01' }]
  it('parses', () => {
    expect(parseQuoteSpec('ใบเสนอที่หมดอายุแล้ว')).toEqual({ focus: 'expired' })
    expect(parseQuoteSpec('ใบเสนอไหนใกล้หมดอายุ')).toEqual({ focus: 'expiring' })
    expect(parseQuoteSpec('ใบเสนอราคาที่หมดอายุ')).toEqual({ focus: 'expired' })
  })
  it('lists expired only', () => {
    const t = quoteBriefText(quoteStats({ quotes, today: '2026-12-06' }), { focus: 'expired' })
    expect(t).toContain('⌛ หมดอายุแล้ว (ลูกค้ายังไม่ตอบ) (1 ใบ)')
    expect(t).toContain('วิภา — หมดไป 5 วัน')
    expect(t).not.toContain('สมชาย')
    const all = quoteBriefText(quoteStats({ quotes, today: '2026-12-06' }), { focus: 'all' })
    expect(all.match(/หมดอายุแล้ว/g).length).toBe(1)
  })
})

import { quoteFollowUps } from './quoteQuestions.js'
describe('v1.0.1975 follow-up chip for expired', () => {
  it('suggests expired list', () => {
    const st = quoteStats({ quotes: [{ status: 'sent', customerName: 'วิภา', validUntil: '2026-12-01' }], today: '2026-12-06' })
    expect(quoteFollowUps(st, { focus: 'all' })).toContain('ใบเสนอที่หมดอายุแล้ว')
    expect(quoteFollowUps(st, { focus: 'expired' })).not.toContain('ใบเสนอที่หมดอายุแล้ว')
  })
})
