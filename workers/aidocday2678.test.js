// (v1.0.2678) 18:00 บรรทัด AI อ่านเอกสารวันนี้
import { describe, it, expect } from 'vitest'
import { aiDocDayLine } from './daily-report.js'
describe('aiDocDayLine', () => {
  it('counts today (Bangkok) only', () => {
    const docs = [
      { kind: 'audio', category: 'chat_capture', status: 'saved', createdAt: '2026-12-22T03:00:00Z' },
      { kind: 'image', category: 'chat_capture', status: 'read', createdAt: '2026-12-22T05:00:00Z' },
      { kind: 'image', category: 'customer_doc', status: 'saved', createdAt: '2026-12-21T18:00:00Z' },
      { kind: 'image', category: 'campaign', status: 'saved', createdAt: '2026-12-21T16:00:00Z' },
    ]
    expect(aiDocDayLine(docs, '2026-12-22')).toBe('  • 📥 ให้ AI อ่านวันนี้: 3 ฉบับ (🎙 เสียงคุย 1 · 💬 แชต 1 · 🪪 เอกสารลูกค้า 1) · บันทึกแล้ว 2 · ยังไม่บันทึก 1')
    expect(aiDocDayLine([], '2026-12-22')).toBe(null)
  })
})
