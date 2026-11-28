import { describe, it, expect } from 'vitest'
import { financeFailAnswer } from './financeQueue.js'

describe('financeFailAnswer', () => {
  const rows = [
    { custName: 'ก', model: 'S07', financeCo: 'KBANK', finStatus: 'ไม่ผ่าน', status: 'รอไฟแนนซ์', salesName: 'เอ' },
    { custName: 'ข', finStatus: 'ไม่ผ่าน', status: 'ถอนจอง', salesName: 'เอ' },
    { custName: 'ค', finStatus: 'รอผล', status: 'รอไฟแนนซ์', salesName: 'บี' },
  ]
  it('lists open rejected bookings only', () => {
    const t = financeFailAnswer(rows, { showSeller: true })
    expect(t).toContain('ไม่ผ่าน 1 ใบ')
    expect(t).toContain('• ก · S07 · KBANK · 👤 เอ')
    expect(t).not.toContain('• ข')
  })
  it('honest empty', () => {
    expect(financeFailAnswer(rows, { mine: b => b.salesName === 'บี' })).toBe('✅ ไม่มีใบจองที่ไฟแนนซ์ไม่ผ่าน')
  })
})
