// (v1.0.2535) 09:00 ต่อเซลส์: เอกสารที่ส่งให้บอทอ่านแล้วยังไม่กดบันทึก
import { describe, it, expect } from 'vitest'
import { buildMorningSections } from './daily-report.js'
import { unsavedLineDocs } from '../src/utils/docReader.js'

describe('unsaved LINE docs reminder (v1.0.2535)', () => {
  const ago = h => new Date(Date.now() - h * 3600000).toISOString()
  const docs = [
    { via: 'line', status: 'read', code: 'ab3cd', byName: 'สมศรี', category: 'customer_doc', title: 'สลิปเงินเดือน', customerName: 'วิภา สุขใจ', createdAt: ago(2) },
    { via: 'line', status: 'read', code: 'zz9yy', byName: 'สมศรี', category: 'payment_slip', title: 'สลิปโอน', createdAt: ago(60) },
    { via: 'line', status: 'saved', code: 'sv111', byName: 'สมศรี', category: 'campaign', title: 'โปร', createdAt: ago(2) },
    { via: 'line', status: 'expired', code: 'ex111', byName: 'สมศรี', category: 'campaign', title: 'เก่า', createdAt: ago(100) },
    { via: 'line', status: 'read', code: 'own11', byName: 'เจ้าของ', category: 'campaign', title: 'ของเจ้าของ', createdAt: ago(2) },
    { status: 'read', byName: 'สมศรี', category: 'campaign', title: 'จากเว็บ', createdAt: ago(2) },
  ]
  it('helper: only unsaved LINE reads within 3 days, with days left', () => {
    const r = unsavedLineDocs(docs, new Date().toISOString())
    expect(r.map(x => x.code)).toEqual(['ab3cd', 'zz9yy', 'own11'])
    expect(r[0]).toMatchObject({ by: 'สมศรี', icon: '🪪', name: 'วิภา สุขใจ', left: 2 })
    expect(r[1].left).toBe(0)
  })
  it('09:00 seller section + focus', () => {
    const data = { bookings: [], customers: [], followups: [], testDrives: [], programs: [], events: [], appointments: [], quotes: [], rivalDocs: docs }
    const t = buildMorningSections(data, { today: '2026-12-21' }).map(s => s.text).join('\n')
    expect(t).toContain('👤 สมศรี')
    expect(t).toContain('📥 เอกสารที่ส่งให้ AI อ่านแล้ว ยังไม่กดบันทึก: 2 ฉบับ')
    expect(t).toContain('🪪 สลิปเงินเดือน · วิภา สุขใจ · รหัส ab3cd')
    expect(t).toContain('💸 สลิปโอน · รหัส zz9yy · หมดอายุวันนี้')
    expect(t).not.toContain('ของเจ้าของ')
  })
})
