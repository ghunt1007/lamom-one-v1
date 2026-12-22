import { describe, it, expect, vi, beforeEach } from 'vitest'
const st = { role: 'sales', scope: null }
vi.mock('../core/store.js', () => ({ getState: k => (k === 'role' ? st.role : null) }))
vi.mock('../core/hierarchy.js', async () => {
  const norm = s => String(s || '').trim()
  return { getVisibilityScope: async () => st.scope, scopeIncludesRecord: (s, o, r) => !!s.companyOnly || s.names.has(norm(o)) || !!(r?.createdByUid && s.uids.has(r.createdByUid)) }
})
const { mineRows } = await import('./sellerView.js')
const rows = [{ id: 1, salesName: 'เอ' }, { id: 2, salesName: 'บี' }, { id: 3, salesName: '' }, { id: 4, salesName: 'บี', createdByUid: 'u' }]
beforeEach(() => { st.role = 'sales'; st.scope = { names: new Set(['เอ']), uids: new Set(['u']) } })
describe('mineRows', () => {
  it('เซลส์เห็นของตัวเอง + ไม่มีผู้ดูแล + ที่ตัวเองสร้าง', async () => { expect((await mineRows(Promise.resolve(rows), 'salesName')).map(r => r.id)).toEqual([1, 3, 4]) })
  it.each(['finance', 'manager', 'owner', 'service'])('%s เห็นครบ', async role => { st.role = role; expect((await mineRows(rows, 'salesName')).length).toBe(4) })
  it('โหลดไม่ได้ → รายการว่าง', async () => { expect(await mineRows(null, 'x')).toEqual([]) })
})
