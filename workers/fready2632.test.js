import { describe, it, expect } from 'vitest'
import { buildMorningSections } from './daily-report.js'
import { docsFor } from '../src/utils/finDocList.js'

describe('v1.0.2632 09:00 เอกสารไฟแนนซ์ครบแล้ว ยังไม่ส่งธนาคาร', () => {
  it('seller gets fready line + focus item', () => {
    const today = '2026-12-21'
    const occ = 'พนักงานบริษัทเอกชน'
    const customers = [{ id: 'c1', firstName: 'มานี', lastName: 'ใจดี', phone: '0811111111', assignedTo: 'วิภา' }]
    const finApps = [{ id: 'f1', customerId: 'c1', custName: 'มานี ใจดี', status: 'draft', occupation: occ, documents: docsFor(occ), bank: 'กสิกร', submittedDate: '2026-12-18' }]
    const secs = buildMorningSections({ bookings: [], customers, followups: [], testDrives: [], finApps }, { today })
    const txt = JSON.stringify(secs)
    expect(txt).toContain('📨 เอกสารไฟแนนซ์ครบแล้ว ยังไม่ส่งธนาคาร: 1 ราย')
    expect(txt).toContain('มานี ใจดี (กสิกร) · ร่างไว้ 3 วัน')
    expect(txt).toContain('ส่งไฟแนนซ์ มานี ใจดี (กสิกร) — เอกสารครบแล้ว')
  })
})
