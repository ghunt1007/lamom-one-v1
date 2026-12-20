// (v1.0.2565) LAMI "ลิงก์ใบเสนอ <ชื่อ>" / "ลิงก์ติดตามรถ <ชื่อ>"
import { describe, it, expect, vi } from 'vitest'

const quotes = [{ id: 'q1', customerName: 'คุณวิภา สุขใจ', phone: '0812345678', vehicleLabel: 'DEEPAL S07', status: 'sent', salesperson: 'สมชาย', finalPrice: 1149000 }]
const bookings = [{ id: 'b1', custName: 'คุณวิภา สุขใจ', phone: '0812345678', bookingNo: 'BK-1', status: 'รอรถ', salesName: 'สมชาย', shareToken: 'ABCDEFGHJKLMNPQRSTUVWX' }]
const update = vi.fn(async () => true)
vi.mock('../core/db.js', () => ({ listDocs: async col => (col === 'quotations' ? quotes : bookings), updateDocData: (...a) => update(...a) }))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
vi.mock('./managerRole.js', () => ({ isManagerRole: () => false }))
vi.mock('./myName.js', () => ({ myName: () => 'สมชาย' }))

const { loadShareLinkAnswer } = await import('./lamiCommandCard.js')
describe('loadShareLinkAnswer', () => {
  it('ignores other questions', async () => { expect(await loadShareLinkAnswer('ยอดเดือนนี้')).toBeNull() })
  it('quote link creates token once and gives copy text', async () => {
    const r = await loadShareLinkAnswer('ลิงก์ใบเสนอ วิภา')
    expect(r.text).toContain('quote.html?t='); expect(r.copy).toContain('quote.html?t=')
    expect(update).toHaveBeenCalledWith('quotations', 'q1', expect.objectContaining({ shareToken: expect.any(String) }))
  })
  it('search mode never writes', async () => {
    update.mockClear()
    const r = await loadShareLinkAnswer('ลิงก์ใบเสนอ วิภา', { create: false })
    expect(update).not.toHaveBeenCalled(); expect(r.text).toContain('กด Enter')
  })
  it('track link reuses token', async () => {
    update.mockClear()
    const r = await loadShareLinkAnswer('ลิงก์ติดตามรถ 0812345678')
    expect(r.text).toContain('track.html?t=ABCDEFGHJKLMNPQRSTUVWX'); expect(update).not.toHaveBeenCalled()
  })
})
