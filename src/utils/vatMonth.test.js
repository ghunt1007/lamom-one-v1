import { describe, it, expect } from 'vitest'
import { vatMonthFor, vatMonthBad, filedVatMonths, vatClosed } from './vatMonth.js'
import { vatRows, pp30Figures, vatChecks } from './taxFigures.js'
import { vatAnswer } from './opsQuestions.js'

describe('v1.0.3364 ใบกำกับภาษีซื้อที่มาช้า', () => {
  it('งวดยังเปิดใช้เดือนในใบ งวดปิดแล้วเลื่อนไปงวดที่เปิดอยู่', () => {
    expect(vatMonthFor('2026-12-05', '2026-12-29')).toBe('2026-12')
    expect(vatMonthFor('2026-11-05', '2026-12-20')).toBe('2026-11')
    expect(vatMonthFor('2026-11-05', '2026-12-20', ['2026-11'])).toBe('2026-12')
    expect(vatMonthFor('2026-11-05', '2026-12-29')).toBe('2026-12')
    expect(vatMonthFor('2026-12-05', '2027-01-24')).toBe('2027-01')
    expect(vatClosed('2026-11', '2026-12-23')).toBe(false)
  })
  it('ครบ 6 เดือนพอดียังใช้ได้ เกินแล้วไม่ได้', () => {
    expect(vatMonthFor('2026-06-30', '2026-12-29')).toBe('2026-12')
    expect(vatMonthFor('2026-05-31', '2026-12-29')).toBe('')
    expect(vatMonthBad('2026-06-30', '2026-12')).toBe('')
    expect(vatMonthBad('2026-05-31', '2026-12')).toContain('พฤศจิกายน 2569')
    expect(vatMonthBad('2026-12-01', '2026-11')).toContain('ไม่ก่อน')
  })
  it('สถานะยื่นล่าสุดชนะ', () => {
    const d = (status, createdAt) => ({ baseId: 'auto-pp30-2026-11', status, createdAt })
    expect(filedVatMonths([d('filed', '2'), d('pending', '1')])).toEqual(['2026-11'])
    expect(filedVatMonths([d('filed', '1'), d('pending', '2'), { baseId: 'auto-pnd1-2026-11', status: 'filed' }])).toEqual([])
  })
  it('ยอดภาษีย้ายไปงวดที่เลือก และหน้าภาษีกับคำตอบ LAMI ตรงกัน แม้บิลต่างจากที่สั่ง', () => {
    const sales = [{ id: 'a', date: '2026-12-05', salePrice: 1070000, cost: 963000 }]
    const pos = [{ id: 'p', supplier: 'ก', cat: 'parts', status: 'received', amount: 9999, requestDate: '2026-11-01', billNo: 'B1', billDate: '2026-11-05', billAmount: 10700, billVat: 'yes', vatMonth: '2026-12' },
      { id: 'n', supplier: 'ข', cat: 'parts', status: 'received', amount: 10700, requestDate: '2026-12-01', billDate: '2026-12-05', billAmount: 10700, billVat: 'no' }]
    const vr = vatRows(sales, pos)
    expect(pp30Figures(vr, '2026-11')).toBeNull()
    expect(pp30Figures(vr, '2026-12').vatAmount).toBe(6300)
    expect(vatAnswer({ sales, pos, today: '2026-12-29' }).text).toContain('฿6,300')
    expect(vatChecks({ sales, pos }, '2026-12').find(x => x.icon === '🖊')?.sub).toContain('ถือเป็นภาษีซื้อในเดือนภาษี ธันวาคม 2569')
  })
})
