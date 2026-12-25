// (v1.0.3128) โอนลูกค้าทั้งหมดของคนหนึ่ง · ลูกค้าเก่าที่ควรปลุก · ซื้อรถกับเราเกิน 1 คัน
import { describe, it, expect } from 'vitest'
import { parseOpsSpec, handoverAnswer } from './opsQuestions.js'

describe('v1.0.3128', () => {
  it('parses', () => {
    expect(parseOpsSpec('โอนสมชายทั้งหมดไปให้กมล')).toEqual({ kind: 'handover', from: 'สมชาย', to: 'กมล' })
    expect(parseOpsSpec('โอนลูกค้าทั้งหมดของวิภาให้อนันต์')).toEqual({ kind: 'handover', from: 'วิภา', to: 'อนันต์' })
    expect(parseOpsSpec('ย้ายมาลีไปให้วิภา')?.kind).not.toBe('handover')
    expect(parseOpsSpec('ลูกค้าเก่าที่ควรปลุก')).toEqual({ kind: 'wake' })
    expect(parseOpsSpec('ลูกค้าที่ซื้อรถกับเราเกิน 1 คัน')?.kind).toBe('repeat')
  })
  it('counts and links with the full seller name', () => {
    const r = handoverAnswer([{ assignedTo: 'สมชาย ใจดี', stage: 'lead' }, { assignedTo: 'สมชาย ใจดี', stage: 'delivered' }, { assignedTo: 'วิภา' }], { from: 'สมชาย', to: 'กมล' })
    expect(r.n).toBe(2)
    expect(r.text).toContain('ยังไม่ปิดการขาย 1 คน')
    expect(decodeURIComponent(r.go.path.replace(/\+/g, ' '))).toBe('/hr/staff?handover=สมชาย ใจดี&to=กมล')
    expect(handoverAnswer([], { from: 'ก', to: 'ข' }).n).toBe(0)
  })
})
