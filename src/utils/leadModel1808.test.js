import { describe, it, expect } from 'vitest'
import { parseOpsSpec, leadModelAnswer } from './opsQuestions.js'

describe('leadmodel (v1.0.1808)', () => {
  it('parses model questions', () => {
    expect(parseOpsSpec('ใครสนใจ S07 บ้าง')).toEqual({ kind: 'leadmodel', model: 'S07' })
    expect(parseOpsSpec('ลูกค้าที่สนใจ DEEPAL S05')).toEqual({ kind: 'leadmodel', model: 'DEEPAL S05' })
    expect(parseOpsSpec('ลีดสนใจ L07 กี่คน')).toEqual({ kind: 'leadmodel', model: 'L07' })
    expect(parseOpsSpec('คุณเอ สนใจรุ่นอะไร')?.kind).not.toBe('leadmodel')
    expect(parseOpsSpec('ตารางวันนี้')).toEqual({ kind: 'apptday', day: 'today' })
    expect(parseOpsSpec('รถเข้าวันนี้')).toEqual({ kind: 'arrived', days: 1 })
  })
  it('answers open leads, hot first', () => {
    const r = leadModelAnswer([
      { firstName: 'เอ', stage: 'lead', interestedModel: 'DEEPAL S07', temperature: 'cold' },
      { firstName: 'บี', stage: 'pp', interestedModel: 'S07', temperature: 'hot', assignedTo: 'วิภา' },
      { firstName: 'ซี', stage: 'booked', interestedModel: 'S07' },
      { firstName: 'ดี', stage: 'lead', interestedModel: 'L07' },
    ], { model: 'S07' })
    expect(r.n).toBe(2)
    expect(r.text.split('\n')[1]).toContain('บี · HOT')
  })
})
