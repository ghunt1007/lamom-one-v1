import { describe, it, expect } from 'vitest'
import { moneyAsk, dupText, aheadText, vatCheckText } from './moneyAsk.js'
import { houseLine, HOUSE_OPS } from '../../workers/houseLine.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('ถามเรื่องตรวจเงิน (v1.0.3331)', () => {
  it('เข้าใจคำถาม', () => {
    for (const q of ['มีจ่ายซ้ำไหม', 'เดือนนี้มีเบิกซ้ำไหม']) expect(moneyAsk(q)).toMatchObject({ kind: 'dup', prev: false })
    expect(moneyAsk('เดือนก่อนมีจ่ายซ้ำไหม').prev).toBe(true)
    for (const q of ['เดือนหน้าต้องจ่ายอะไรบ้าง', 'เงินที่ต้องจ่ายข้างหน้า', '60 วันข้างหน้าต้องจ่ายเท่าไหร่', 'เงินพอจ่ายไหม']) expect(moneyAsk(q)?.kind).toBe('ahead')
    for (const q of ['ตรวจก่อนยื่น ภ.พ.30', 'ก่อนยื่น VAT ต้องดูอะไร']) expect(moneyAsk(q)?.kind).toBe('vatcheck')
    for (const q of ['วิภาต้องจ่ายอีกเท่าไหร่', 'ลูกค้าจ่ายซ้ำทำยังไง', 'เดือนหน้าขายได้กี่คัน']) expect(['dup', 'ahead', 'vatcheck']).not.toContain(moneyAsk(q)?.kind)
  })
  it('ข้อความตอบ', () => {
    const claims = [{ id: '1', amount: 500, date: '2026-12-01', staffName: 'วิภา', desc: 'ค่าน้ำมันรถ', status: 'approved' }], petty = [{ id: '2', type: 'out', amount: 500, time: '2026-12-02T03:00:00Z', by: 'วิภา', desc: 'ค่าน้ำมันรถ' }]
    expect(dupText({ claims, petty }, '2026-12')).toContain('1 คู่')
    expect(dupText({ claims }, '2026-12')).toContain('ไม่พบ')
    expect(HOUSE_OPS.hs_dup.run({ expense_claims: claims, petty_cash: petty, expense_approvals: [], cash_flow: [] }, {}, '2026-12-29').text).toContain('01/12/2569')
    expect(aheadText({ rows: [{ date: '2026-12-31', label: 'เงินเดือน', amt: 100 }], out: 100, left: null, low: null, late: 0 }, 30)).toContain('31/12/2569 เงินเดือน')
    expect(aheadText({ rows: [], out: 0 }, 30, ['เงินเดือน'])).toContain('เปิดอ่านเงินเดือนไม่ได้')
    expect(vatCheckText([], '2026-11')).toContain('ไม่พบ')
  })
  it('ไลน์รับคำถามเดียวกัน', () => {
    expect(houseLine('มีจ่ายซ้ำไหม')).toMatchObject({ kind: 'hs_dup' })
    expect(parseLineCommand('มีจ่ายซ้ำไหม')).toMatchObject({ kind: 'hs_dup' })
    expect(parseLineCommand('เดือนหน้าต้องจ่ายอะไรบ้าง')).toMatchObject({ kind: 'hs_ahead' })
  })
})
