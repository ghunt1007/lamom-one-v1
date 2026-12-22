import { describe, it, expect } from 'vitest'
import { buildMorningReminder } from './daily-report.js'

describe('09:00 โปรคู่แข่งใหม่ (v1.0.2690)', () => {
  const base = { bookings: [], customers: [], followups: [], testDrives: [], programs: [], events: [], appointments: [], quotes: [], finApps: [] }
  it('มีโปรอ่านเมื่อวาน → บรรทัดเดียว · ของเก่า/หมดแล้ว → ไม่มี', () => {
    const rivalDocs = [
      { category: 'rival_promo', title: 'โปรคู่แข่ง BYD: Seal ลด 1 แสน', brand: 'BYD', models: 'Seal', validTo: '2026-12-31', createdAt: '2026-12-21T10:00:00Z' },
      { category: 'rival_promo', title: 'เก่า', createdAt: '2026-12-10T10:00:00Z' },
      { category: 'rival_promo', title: 'หมด', validTo: '2026-12-20', createdAt: '2026-12-21T10:00:00Z' },
    ]
    const t = buildMorningReminder({ ...base, rivalDocs }, { today: '2026-12-22' })
    expect(t).toContain('📢 คู่แข่งออกโปรใหม่ (เตรียมคำตอบลูกค้าไว้): BYD Seal Seal ลด 1 แสน ถึง 31/12/2569')
    expect(t).not.toContain('เก่า'); expect(t).not.toContain(' หมด')
    expect(buildMorningReminder({ ...base, rivalDocs: [] }, { today: '2026-12-22' })).not.toContain('คู่แข่งออกโปรใหม่')
  })
})
