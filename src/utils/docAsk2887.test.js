import { describe, it, expect } from 'vitest'
import { docAskSpec as S, docAskAnswer as A } from './docAsk.js'
import { DOC_CATEGORIES as cats } from './docReader.js'
import { salesPhraseRewrite as R } from './salesPhrase.js'
describe('v1.0.2887 หา/ลบ/ติดตามเอกสาร', () => {
  it('เข้าใจคำถาม', () => {
    for (const [q, r] of [['หาประกาศเรื่องแบต', { mode: 'find', word: 'แบต' }], ['หาเอกสาร ประกาศดอกเบี้ย', { mode: 'find', word: 'ประกาศดอกเบี้ย' }], ['ประกาศเรื่องแบตว่ายังไง', { mode: 'find', word: 'แบต' }], ['ลบเอกสารล่าสุด', { mode: 'undo' }], ['ยกเลิกบันทึกเอกสารล่าสุด', { mode: 'undo' }], ['เอกสารที่อ่านไม่ออกมีไหม', { mode: 'failed' }],
      ['โปรที่โยนเข้ามาบันทึกหรือยัง', { mode: 'unsaved' }], ['เอกสารสัปดาห์นี้มีอะไรบ้าง', { mode: 'list', day: 'week' }], ['ราคารถใหม่มีอะไรเปลี่ยน', { mode: 'latest', cat: 'price_list' }]]) expect(S(q), q).toMatchObject({ kind: 'docask', ...r })
    for (const q of ['หาเอกสารของวิภา', 'เอกสารของวิภา', 'วิภาส่งเอกสารแล้ว', 'ลบเอกสาร abcde']) expect(S(q), q).toBeNull()
    expect(S('ประกาศล่าสุดว่ายังไง')).toMatchObject({ mode: 'latest' }); expect(R('แคมเปญเดือนนี้หมดวันไหน')).toBe('มีโปรอะไรบ้าง')
  })
  it('ค้นและลบ', () => {
    const docs = [{ category: 'knowledge', status: 'saved', title: 'ประกาศรับประกัน', keyPoints: ['รับประกันแบตเตอรี่ 8 ปี'], createdAt: '2026-12-10T03:00:00Z', code: 'abc23' }, { category: 'campaign', status: 'read', title: 'โปร', createdAt: '2026-12-01T03:00:00Z' }]
    const o = { today: '2026-12-23' }
    expect(A({ docs, cats }, S('หาประกาศเรื่องแบต'), o)).toMatchObject({ n: 1 }); expect(A({ docs, cats }, S('หาประกาศเรื่องแบต'), o).text).toContain('8 ปี')
    expect(A({ docs, cats }, S('หาประกาศเรื่องยาง'), o).n).toBe(0); expect(A({ docs, cats }, S('ลบเอกสารล่าสุด'), o).text).toContain('ลบเอกสาร abc23')
    expect(A({ docs, cats }, S('หาประกาศเรื่องแบต'), { ...o, see: () => false }).n).toBe(0)
  })
})
