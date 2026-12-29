import { describe, it, expect } from 'vitest'
import { lateDeadlines, lateFee, onlineOf, upcomingDeadlines, taxDueLine } from './taxDeadlines.js'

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
    const t2 = buildMorningReminder({ bookings: [], customers: [], followups: [], complianceDone: ['pnd1-2026-12', 'pnd3-2026-12', 'pp30-2026-11'] }, { today: '2027-01-05' })
    expect(t2).not.toContain('🧾')
  })
})

describe('v1.0.3400 เลยกำหนดแล้วไม่หาย', () => {
  it('งวดที่พ้นวันยื่นออนไลน์ยังขึ้น จนกว่าจะกดว่ายื่น', () => {
    const l = lateDeadlines('2026-12-29').map(x => x.key)
    expect(l).toContain('pp30-2026-11'); expect(l).toContain('sso-2026-11'); expect(l).not.toContain('pp30-2026-12')
    expect(lateDeadlines('2026-12-23').map(x => x.key)).not.toContain('pp30-2026-11')
    expect(lateDeadlines('2026-12-29', new Set(['pp30-2026-11'])).map(x => x.key)).not.toContain('pp30-2026-11')
    expect(lateDeadlines('2027-01-02').map(x => x.key)).toContain('pp30-2026-11')
  })
  it('LINE เตือนเฉพาะร้านที่ใช้ปุ่มยื่นแล้ว', () => {
    expect(taxDueLine('2026-12-29')).toBe('')
    expect(taxDueLine('2026-12-29', new Set(['pnd1-2026-11', 'pnd3-2026-11', 'sso-2026-11', 'ewf-2026-11']))).toBe('🧾 เลยกำหนดแล้วยังไม่ได้กดว่ายื่น: ' + lateDeadlines('2026-12-29').find(x => x.key === 'pp30-2026-11').title)
  })
  it('เงินเพิ่ม 1.5% ต่อเดือน เศษของเดือนนับเต็ม ไม่เกินตัวภาษี', () => {
    expect(lateFee('pp30-2026-11', '2026-12-23', '2026-12-24', 10000)).toEqual({ months: 1, fee: 150 })
    expect(lateFee('pp30-2026-11', '2026-12-23', '2027-01-23', 10000).months).toBe(1)
    expect(lateFee('pnd50-2025', '2026-05-30', '2026-07-31', 100000)).toEqual({ months: 3, fee: 4500 })
    expect(lateFee('pp30-2015-01', '2015-02-15', '2026-02-15', 1000).fee).toBe(1000)
    expect(lateFee('pp30-2026-11', '2026-12-23', '2026-12-23', 10000)).toBe(null); expect(lateFee('sso-2026-11', '2026-12-15', '2026-12-20', 10000)).toBe(null)
    expect(onlineOf({ key: 'pp30-2026-11', date: '2026-12-15' })).toBe('2026-12-23')
  })
})
describe('กำหนดของบริษัท', () => {
  it('ประชุมผู้ถือหุ้น บอจ.5 และส่งงบ แยกจาก ภ.ง.ด.50', () => {
    const t = upcomingDeadlines('2027-04-20', 45).filter(x => x.category === 'บริษัท')
    expect(t.map(x => [x.key, x.date])).toEqual([['agm-2026', '2027-04-30'], ['bor5-2026', '2027-05-14'], ['fs-2026', '2027-05-30']])
  })
})
