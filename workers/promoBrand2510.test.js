// (v1.0.2510) 09:00 LINE "🎁 โปร": โปรของยี่ห้อหนึ่ง (ไม่ระบุรุ่น) ต้องไม่ขึ้นให้ลูกค้าที่สนใจรถยี่ห้ออื่น
import { describe, it, expect } from 'vitest'
import { buildMorningSections, catalogBrandOf } from './daily-report.js'

describe('morning promo leads respect brand', () => {
  it('catalogBrandOf', () => {
    expect(catalogBrandOf('DEEPAL S07').toUpperCase()).toBe('DEEPAL')
    expect(catalogBrandOf('รถไม่รู้จัก')).toBe('')
  })
  it('DEEPAL all-model campaign skips AION customers', () => {
    const programs = [{ id: 'p1', type: 'brand', title: 'ลดทุกรุ่น', brand: 'DEEPAL', models: [], amount: 20000, dateFrom: '2026-12-19', dateTo: '2026-12-31', status: 'active' }]
    const customers = [
      { id: 'a', firstName: 'เอ', interestedModel: 'DEEPAL S07', stage: 'lead', assignedTo: 'บี', lastContactAt: '2026-12-19' },
      { id: 'b', firstName: 'บีบี', interestedModel: 'AION V', stage: 'lead', assignedTo: 'บี', lastContactAt: '2026-12-19' },
    ]
    const secs = buildMorningSections({ bookings: [], customers, followups: [], programs }, { today: '2026-12-20' })
    const t = secs.map(s => s.text).join('\n')
    expect(t).toContain('เอ')
    expect(t).not.toContain('บีบี')
  })
})
