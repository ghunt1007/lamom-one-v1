import { describe, it, expect } from 'vitest'
import { buildMorningSections, MORNING_CUSTOMER_FIELDS } from './daily-report.js'
import { docsFor } from '../src/utils/finDocList.js'

describe('v1.0.2707 09:00 เอกสารครบแต่ยังไม่เปิดใบยื่นไฟแนนซ์', () => {
  const need = docsFor('')
  const docs = need.map((t, i) => ({ id: 'd' + i, category: 'customer_doc', status: 'saved', savedTo: { customerId: 'c1' }, title: t, summary: '', createdAt: '2026-12-21T01:00:00Z' }))
  const customers = [{ id: 'c1', firstName: 'มานี', lastName: 'ใจดี', assignedTo: 'วิภา' }]
  it('seller line + focus', () => {
    expect(MORNING_CUSTOMER_FIELDS).toContain('occupation')
    const txt = JSON.stringify(buildMorningSections({ bookings: [], customers, followups: [], testDrives: [], rivalDocs: docs, finApps: [] }, { today: '2026-12-22' }))
    expect(txt).toContain('🏦 เอกสารครบแล้ว (ส่งให้ AI อ่าน) ยังไม่เปิดใบยื่นไฟแนนซ์: 1 ราย')
    expect(txt).toContain('เปิดใบยื่นไฟแนนซ์ มานี ใจดี')
  })
  it('has app → nothing', () => {
    const txt = JSON.stringify(buildMorningSections({ bookings: [], customers, followups: [], testDrives: [], rivalDocs: docs, finApps: [{ customerId: 'c1', status: 'draft' }] }, { today: '2026-12-22' }))
    expect(txt).not.toContain('ยังไม่เปิดใบยื่นไฟแนนซ์')
  })
})
