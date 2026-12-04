import { describe, it, expect, vi, afterEach } from 'vitest'
const fsDoc = (id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/x/${id}`, fields } })
const S = v => ({ stringValue: v })
describe('lineCatalog (v1.0.1742)', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('applies price overrides from the app', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
      const body = opt.body ? JSON.parse(opt.body) : null
      const ok = j => ({ ok: true, status: 200, json: async () => j })
      const col = body?.structuredQuery?.from?.[0]?.collectionId
      if (col === 'vehicle_catalog_overrides') return ok([fsDoc('o1', { vehicleId: S('DP_S05_LITE_X'), price: { integerValue: '1' } })])
      if (col === 'vehicle_catalog_additions') return ok([fsDoc('a1', { id: S('MY1'), brand: S('Deepal'), model: S('ZZ9'), variant: S('Base'), price: { integerValue: '555000' } })])
      return ok([])
    }))
    const { lineCatalog } = await import('./daily-report.js')
    const { parsePaySpec } = await import('../src/utils/payQuestions.js')
    const list = await lineCatalog({ FIREBASE_PROJECT_ID: 'p' }, 'tok')
    expect(parsePaySpec('ผ่อน ZZ9 ดาวน์ 20% 60 งวด', list)).toMatchObject({ price: 555000, months: 60, downPct: 20 })
    expect(list.length).toBeGreaterThan(100)
  })
})
