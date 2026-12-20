import { describe, it, expect, vi } from 'vitest'

const now = new Date().toISOString()
vi.mock('../core/db.js', () => ({
  listDocs: async col => col === 'ai_documents'
    ? [{ id: 'a1', category: 'rival_quote', status: 'saved', rival: { dealer: 'โชว์รูม X', brand: 'DEEPAL', model: 'S07', discount: 50000 }, savedTo: { customerId: 'C1' }, createdAt: now },
       { id: 'a2', category: 'rival_quote', status: 'saved', rival: { dealer: 'โชว์รูม Y', model: 'S05' }, savedTo: { customerId: 'C9' }, createdAt: now, byName: 'คนอื่น' }]
    : [],
}))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))
vi.mock('./managerRole.js', () => ({ isManagerRole: () => false }))
vi.mock('./myName.js', () => ({ myName: () => 'บี' }))

describe('LAMI rival answer (v1.0.2524)', () => {
  it('seller sees only visible customers', async () => {
    const { loadRivalAnswer } = await import('./lamiCommandCard.js')
    expect(await loadRivalAnswer('ยอดวันนี้', Promise.resolve([]))).toBe(null)
    const r = await loadRivalAnswer('ใครเอาใบเสนอร้านอื่นมาบ้าง', Promise.resolve([{ id: 'C1', firstName: 'วิภา', lastName: 'สุขใจ', assignedTo: 'บี' }]))
    expect(r.text).toContain('(30 วัน): 1 คน')
    expect(r.text).toContain('- วิภา สุขใจ · DEEPAL S07 · โชว์รูม X ลด 50,000')
    expect(r.go.path).toBe('/crm/my-day')
  })
})
