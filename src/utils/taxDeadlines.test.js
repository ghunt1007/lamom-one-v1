import { describe, it, expect } from 'vitest'
import { upcomingDeadlines, taxDueLine } from './taxDeadlines.js'

describe('upcomingDeadlines', () => {
  it('ปลายธันวา: ของเดือนธันวายื่นมกราคม และ ภ.ง.ด.1ก ยังไม่เข้า 30 วัน', () => {
    const r = upcomingDeadlines('2026-12-25', 30)
    expect(r.map(x => x.key)).toEqual(['pnd1-2026-12', 'pnd3-2026-12', 'pp30-2026-12', 'sso-2026-12'])
    expect(r[0]).toMatchObject({ date: '2027-01-07', online: '2027-01-15', daysLeft: 13 })
  })
  it('เลยวันยื่นกระดาษแต่ยังทันออนไลน์ ยังโชว์ · ยื่นแล้วไม่โชว์', () => {
    const r = upcomingDeadlines('2027-01-10', 10, new Set(['pnd3-2026-12']))
    expect(r.map(x => x.key)).toEqual(['pnd1-2026-12', 'pp30-2026-12', 'sso-2026-12'])
    expect(r[0].daysLeft).toBe(-3)
  })
  it('รายปี: ภ.ง.ด.1ก สิ้น ก.พ. (ปีอธิกสุรทิน)', () => {
    const r = upcomingDeadlines('2028-02-20', 10)
    expect(r.find(x => x.key === 'pnd1a-2027').date).toBe('2028-02-29')
  })
})

describe('taxDueLine', () => {
  it('ภายใน 3 วัน', () => {
    expect(taxDueLine('2027-01-05')).toContain('ภ.ง.ด.1 เงินเดือน ธ.ค. 2569 07/01/2570')
    expect(taxDueLine('2026-12-25')).toBe('')
    expect(taxDueLine('2027-01-15')).toContain('วันนี้')
  })
})

import { buildMorningReminder } from '../../workers/daily-report.js'
describe('ข้อความ 09:00', () => {
  it('ใส่บรรทัดใกล้กำหนดยื่น และไม่ใส่ที่ยื่นแล้ว', () => {
    const t = buildMorningReminder({ bookings: [], customers: [], followups: [] }, { today: '2027-01-05' })
    expect(t).toContain('🧾 ใกล้กำหนดยื่น: ภ.ง.ด.1 เงินเดือน ธ.ค. 2569')
    const t2 = buildMorningReminder({ bookings: [], customers: [], followups: [], complianceDone: ['pnd1-2026-12', 'pnd3-2026-12'] }, { today: '2027-01-05' })
    expect(t2).not.toContain('🧾')
  })
})
