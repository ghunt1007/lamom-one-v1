import { describe, it, expect } from 'vitest'
import { soldInReviewPeriod } from './salesRows.js'
import { pettyAnswer } from './opsQuestions.js'
import { lineOpsAnswer } from '../../workers/lineOps.js'

describe('v1.0.3258', () => {
  it('คะแนนประเมิน: นับรถที่ส่งมอบเฉพาะงวดนั้นและคนนั้น', () => {
    const sold = [{ salesName: 'กมล', date: '2026-10-02' }, { salesName: 'กมล', date: '2026-12-31' }, { salesName: 'กมล', date: '2026-09-30' }, { salesName: 'สมชาย', date: '2026-11-01' }]
    expect(soldInReviewPeriod(sold, 'กมล', 'Q4/2026')).toBe(2)
    expect(soldInReviewPeriod(sold, 'กมล', 'ประจำปี 2026')).toBe(3)
    expect(soldInReviewPeriod(sold, 'กมล', 'Q4/2025')).toBe(0)
    expect(soldInReviewPeriod(sold, '', 'Q4/2026')).toBe(0)
  })
  it('เงินสดย่อย: ใช้วงเงินที่ตั้งไว้ ถ้ายังไม่ตั้งบอกว่ายังไม่ตั้ง ไม่เดายอด', () => {
    const rows = [{ type: 'out', amount: 3000, status: 'approved', time: '2026-12-10' }]
    expect(pettyAnswer(rows, { today: '2026-12-28', float: 50000 }).text).toContain('47,000')
    expect(pettyAnswer(rows, { today: '2026-12-28' }).text).toMatch(/ยังไม่ได้ตั้งวงเงิน[^]*เดือนนี้ .*3,000/)
  })
  it('ไลน์อ่านวงเงินจากที่เดียวกับหน้าเว็บ', () => {
    const raw = { petty_cash: [{ type: 'out', amount: 3000, status: 'approved', time: '2026-12-10' }], finance_settings: [{ id: 'petty_cash', float: 50000 }] }
    expect(JSON.stringify(lineOpsAnswer('petty', { kind: 'petty' }, raw, '2026-12-28', () => true))).toContain('47,000')
  })
})
