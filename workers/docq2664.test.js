// (v1.0.2664) 09:00 รวมเอกสารที่อ่านในแอปแล้วยังไม่บันทึก (มีผลอ่านเก็บไว้)
import { describe, it, expect } from 'vitest'
import { buildMorningSections } from './daily-report.js'
import { unsavedLineDocs } from '../src/utils/docReader.js'

describe('unsaved web docs in 09:00 (v1.0.2664)', () => {
  const ago = h => new Date(Date.now() - h * 3600000).toISOString()
  const docs = [
    { status: 'read', byName: 'สมศรี', category: 'chat_capture', title: 'คุยลูกค้า', customerName: 'วิภา', pending: { chat: { model: 'Seal' } }, createdAt: ago(3) },
    { status: 'read', byName: 'สมศรี', category: 'campaign', title: 'ไม่มีผลเก็บ', createdAt: ago(3) },
    { status: 'read', byName: 'สมศรี', category: 'campaign', title: 'เก่าเกิน', pending: {}, createdAt: ago(80) },
  ]
  it('helper', () => {
    const r = unsavedLineDocs(docs, new Date().toISOString())
    expect(r.map(x => x.title)).toEqual(['คุยลูกค้า'])
    expect(r[0].code).toBe('')
  })
  it('09:00 text tells to open the app', () => {
    const data = { bookings: [], customers: [], followups: [], testDrives: [], programs: [], events: [], appointments: [], quotes: [], rivalDocs: docs }
    const t = buildMorningSections(data, { today: '2026-12-22' }).map(s => s.text).join('\n')
    expect(t).toContain('เปิดแอป หน้า 📥 โยนเอกสารให้ AI → ✅ เปิดมาบันทึก')
    expect(t).toContain('💬 คุยลูกค้า · วิภา · อ่านในแอป')
  })
})
