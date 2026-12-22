// (v1.0.2669) ข้อความเสียงจากเซลส์ใน LINE → AI ฟังสรุป
import { describe, it, expect } from 'vitest'
import { lineDocInfo, lineDocProblem, docInput, askGeminiDoc, geminiDocBody } from './lineDoc.js'
import { hintFromName, AUDIO_HINT } from '../src/utils/docReader.js'

describe('LINE audio', () => {
  it('info + limits', () => {
    const i = lineDocInfo({ type: 'audio', id: '1', duration: 65000, contentProvider: { type: 'line' } })
    expect(i).toMatchObject({ kind: 'audio', mime: 'audio/mp4', sec: 65 })
    expect(hintFromName(i.name)).toBe(AUDIO_HINT)
    expect(lineDocProblem(i)).toBe('')
    expect(lineDocProblem({ ...i, sec: 30 * 60 })).toMatch(/ยาวเกิน/)
    expect(lineDocInfo({ type: 'file', fileName: 'call.mp3', fileSize: 100 })).toMatchObject({ kind: 'audio', mime: 'audio/mp3' })
    expect(lineDocInfo({ type: 'audio', contentProvider: { type: 'external' } })).toBe(null)
  })
  it('input inline', async () => {
    const x = await docInput({ kind: 'audio', mime: 'audio/mp4' }, new Uint8Array([1, 2, 3]))
    expect(x.inline.mimeType).toBe('audio/mp4')
  })
  it('400 on audio → use the app', async () => {
    const body = geminiDocBody('p', { inline: { mimeType: 'audio/mp4', data: 'AA' } })
    await expect(askGeminiDoc({ GEMINI_API_KEY: 'k' }, body, async () => ({ ok: false, status: 400 }))).rejects.toThrow(/ในแอป/)
  })
})

import { docReadReply } from './lineDoc.js'
import { parseDocReply } from '../src/utils/docReader.js'
describe('LINE chat → test drive quick (v1.0.2680)', () => {
  it('quick นัดทดลองขับ', () => {
    const r = parseDocReply(JSON.stringify({ category: 'chat_capture', chat: { model: 'Seal', tdDate: '2026-12-26', tdTime: '14:00' }, customer: { name: 'วิภา' } }))
    const out = docReadReply(r, { code: 'abcde', today: '2026-12-22', match: { sure: true, best: { id: 'C1', firstName: 'วิภา' }, candidates: [] } })
    expect(out.quick.map(q => q.text)).toContain('นัดทดลองขับ วิภา 26/12 14:00')
  })
})
