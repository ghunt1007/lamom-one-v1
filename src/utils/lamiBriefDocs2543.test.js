// (v1.0.2543) LAMI สรุปลูกค้า: เอกสารที่ได้แล้ว + ใบเสนอร้านอื่น + เงินจอง
import { describe, it, expect, vi } from 'vitest'
const now = new Date().toISOString()
const DATA = {
  ai_documents: [
    { id: 'a1', category: 'customer_doc', title: 'บัตรประชาชน', status: 'saved', savedTo: { customerId: 'c1' }, createdAt: now },
    { id: 'a2', category: 'rival_quote', title: 'ใบร้าน X', status: 'saved', rival: { dealer: 'โชว์รูม X', brand: 'DEEPAL', model: 'S07', discount: 50000 }, savedTo: { customerId: 'c1' }, createdAt: now },
  ],
}
vi.mock('../core/db.js', () => ({
  listDocs: vi.fn(async col => DATA[col] || []), listLive: vi.fn(async col => DATA[col] || []), listAllDocs: vi.fn(async () => []),
  readDoc: vi.fn(async (col, id) => (col === 'bookings' && id === 'b1' ? { id: 'b1', status: 'จอง', bookingDeposit: 5000, bookingDate: '2026-12-10' } : null)),
}))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [], myEffectiveCompanyId: () => null }))
vi.mock('../core/store.js', () => ({ getState: () => ({}) }))

describe('LAMI customer brief docs (v1.0.2543)', () => {
  it('adds rival, deposit and docs lines', async () => {
    const { loadCustomerBrief } = await import('./lamiCommandCard.js')
    const r = await loadCustomerBrief('วิภาถึงไหนแล้ว', Promise.resolve([{ id: 'c1', firstName: 'วิภา', lastName: 'สุขใจ', stage: 'booking', bookingId: 'b1' }]))
    expect(r.text).toContain('🥊')
    expect(r.text).toContain('💸 เงินจอง 5,000: ยังไม่แจ้งการเงินตรวจยอด — โยนรูปสลิปให้ AI')
    expect(r.text).toMatch(/📂 เอกสารที่ได้แล้ว: .*🪪 บัตรประชาชน/)
  })
})
