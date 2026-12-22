import { describe, it, expect } from 'vitest'
import { frameTimes } from './videoFrames.js'
import { fileKind, KIND_LABEL } from './docReader.js'
import { lineDocInfo, lineDocProblem } from '../../workers/lineDoc.js'

describe('v1.0.2740 video → frames', () => {
  it('frame times spread, short clips fewer', () => {
    expect(frameTimes(60)).toEqual([3, 13.8, 24.6, 35.4, 46.2, 57])
    expect(frameTimes(3).length).toBe(2)
    expect(frameTimes(1)).toEqual([0.5])
    expect(frameTimes(NaN)).toEqual([0])
  })
  it('file kind video, audio stays audio', () => {
    expect(fileKind({ name: 'รถ.mp4' })).toBe('video')
    expect(fileKind({ name: 'x.MOV', type: 'video/quicktime' })).toBe('video')
    expect(fileKind({ name: 'a.webm', type: 'audio/webm' })).toBe('audio')
    expect(fileKind({ name: 'a.m4a' })).toBe('audio')
    expect(KIND_LABEL.video).toBe('วิดีโอ')
  })
  it('LINE video → use-the-app message', () => {
    const info = lineDocInfo({ type: 'video', duration: 5000 })
    expect(info.kind).toBe('video')
    expect(lineDocProblem(info)).toContain('📥 โยนเอกสารให้ AI')
    expect(lineDocProblem(lineDocInfo({ type: 'file', fileName: 'car.mp4', fileSize: 100 }))).toContain('🎬')
  })
})

describe('v1.0.2741 hints', async () => {
  const { hintFromText, hintFromName } = await import('./docReader.js')
  it('LINE chat export + new doc names', () => {
    expect(hintFromText('\uFEFF[LINE] ประวัติการแชทกับ วิภา\nบันทึกเมื่อ: 22/12/2569')).toContain('chat_capture')
    expect(hintFromText('[LINE] Chat history with A')).toContain('chat_capture')
    expect(hintFromText('ข้อความทั่วไป')).toBe('')
    expect(hintFromName('ใบส่งมอบ_วิภา.jpg')).toContain('delivery_form')
    expect(hintFromName('แบบประเมิน.pdf')).toContain('csat_form')
  })
})

describe('v1.0.2742 chatTail', async () => {
  const { chatTail } = await import('./docReader.js')
  it('keeps header + latest lines for long LINE exports only', () => {
    const lines = Array.from({ length: 4000 }, (_, i) => `10:${String(i % 60).padStart(2, '0')}\tวิภา\tข้อความที่ ${i}`)
    const s = '[LINE] ประวัติการแชทกับ วิภา\n' + lines.join('\n')
    const out = chatTail(s, 2000)
    expect(out.length).toBeLessThanOrEqual(2000)
    expect(out.startsWith('[LINE] ประวัติการแชทกับ วิภา\n(ตัดข้อความเก่าออก')).toBe(true)
    expect(out).toContain('ข้อความที่ 3999')
    expect(out).not.toContain('ข้อความที่ 5\n')
    expect(chatTail('x'.repeat(3000), 2000).length).toBe(3000)
  })
})

describe('v1.0.2748 catHintText', async () => {
  const { catHintText } = await import('./docReader.js')
  it('names category key', () => {
    expect(catHintText('delivery_form')).toContain('category เป็น "delivery_form"')
    expect(catHintText('nope')).toBe('')
  })
})

describe('v1.0.2750 askSuggest', async () => {
  const { askSuggest } = await import('./docReader.js')
  it('per category, fallback', () => {
    expect(askSuggest('rival_quote')).toContain('ร้านนี้ให้ของแถมอะไรบ้าง')
    expect(askSuggest('other').length).toBe(2)
  })
})
