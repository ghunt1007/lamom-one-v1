import { describe, it, expect, vi } from 'vitest'

vi.mock('../core/db.js', () => ({
  listDocs: async col => col === 'ai_documents' ? [{ id: 'p1', category: 'rival_promo', title: 'โปรคู่แข่ง MG: MG4 ลด 50,000', brand: 'MG', models: 'MG4', validTo: '2099-01-31', createdAt: new Date().toISOString() }] : [],
}))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))

describe('LAMI โปรคู่แข่ง (v1.0.2689)', () => {
  it('ตอบรายการ + ไม่ตอบคำถามอื่น', async () => {
    const { loadRivalPromoAnswer } = await import('./lamiCommandCard.js')
    expect(await loadRivalPromoAnswer('ยอดวันนี้')).toBe(null)
    const r = await loadRivalPromoAnswer('คู่แข่งมีโปรอะไรบ้าง')
    expect(r.text).toContain('MG MG4: MG4 ลด 50,000')
    expect(r.go.path).toBe('/ai/doc-reader')
  })
})
