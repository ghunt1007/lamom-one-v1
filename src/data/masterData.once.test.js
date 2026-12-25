import { describe, it, expect, vi } from 'vitest'
const created = []
vi.mock('../core/db.js', () => ({
  listDocs: async col => { await new Promise(r => setTimeout(r, 5)); return col === 'master_data' ? created.map(id => ({ id })) : [] },
  createDoc: async () => { const id = 'm' + (created.length + 1); created.push(id); return id },
  updateDocData: async () => {},
}))
vi.mock('../core/companyScope.js', () => ({ companyScopeFilters: () => [] }))

describe('v1.0.3150 loadMasterData เรียกพร้อมกัน', () => {
  it('สร้าง master_data แค่ใบเดียว', async () => {
    const { loadMasterData } = await import('./masterData.js')
    await Promise.all([loadMasterData(), loadMasterData(), loadMasterData()])
    expect(created).toEqual(['m1'])
  })
})
