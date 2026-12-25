// (v1.0.3123) ขาดเอกสารอะไร (ยังไม่มีใบยื่น) = รายการตามอาชีพ · ใบเสนอร้านอื่นของ X · ใบส่งรถล่าสุด
import { describe, it, expect } from 'vitest'
import { finDocsGotApply } from './finDocList.js'
import { custAsk } from './custAsk.js'
import { docAskSpec } from './docAsk.js'

describe('v1.0.3123', () => {
  it('no application yet → checklist by occupation + customer text', async () => {
    const r = await finDocsGotApply({ got: { q: 'มาลี', ask: true }, c: { firstName: 'มาลี', lastName: 'ใจงาม', occupation: 'เกษตรกร' }, apps: [], save: async () => {} })
    expect(r.text).toContain('📋 เอกสารที่ต้องเตรียม (เกษตรกร)')
    expect(r.text).toContain('☐ บัตรประชาชน')
    expect(r.copy).toBeTruthy()
    const u = await finDocsGotApply({ got: { q: 'มาลี', ask: true }, c: { firstName: 'มาลี' }, apps: [], save: async () => {} })
    expect(u.text).toContain('ยังไม่รู้อาชีพ')
    const g = await finDocsGotApply({ got: { q: 'มาลี', said: 'บัตรประชาชน' }, c: { firstName: 'มาลี' }, apps: [], save: async () => {} })
    expect(g.text).not.toContain('📋')
  })
  it('rival quote of a customer', () => {
    expect(custAsk('ใบเสนอร้านอื่นของมาลีราคาเท่าไหร่')).toEqual({ who: 'มาลี', topic: 'rival' })
  })
  it('latest stock list', () => {
    expect(docAskSpec('ใบส่งรถล่าสุดมีรุ่นอะไร')).toEqual({ kind: 'docask', mode: 'latest', cat: 'stock_list' })
  })
})
