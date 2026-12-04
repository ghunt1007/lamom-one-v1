import { describe, it, expect, vi } from 'vitest'
vi.mock('../../core/db.js', () => ({ listDocs: vi.fn(), updateDocData: vi.fn(), seedDemoData: vi.fn() }))
vi.mock('../../core/store.js', () => ({ setState: vi.fn(), getState: vi.fn() }))
vi.mock('../../core/router.js', () => ({ navigate: vi.fn() }))
vi.mock('../../utils/notifScope.js', () => ({ notifFilters: vi.fn(), mineOrGeneral: x => x }))
vi.mock('../../i18n/index.js', () => ({ t: k => k }))
import { ackBookingId } from './NotifPanel.js'

describe('ackBookingId (v1.0.1746)', () => {
  it('only for handoff notices pointing at one booking', () => {
    expect(ackBookingId({ type: 'handoff', title: '🏦 งานถึงฝ่ายการเงิน: BK1', link: '/crm/bookings?id=abc%20d' })).toBe('abc d')
    expect(ackBookingId({ type: 'handoff', title: '⏰ ยังไม่มีคนรับเรื่อง: ฝ่ายสต็อก 1 ใบ', link: '/crm/command?dept=stock' })).toBe('')
    expect(ackBookingId({ type: 'handoff', title: '✋ ฝ่ายการเงินรับเรื่องแล้ว: BK1', link: '/crm/bookings?id=x' })).toBe('')
    expect(ackBookingId({ type: 'lead', title: 'งานถึงฝ่าย', link: '/crm/bookings?id=x' })).toBe('')
  })
})
