import { describe, it, expect } from 'vitest'
import { buildWhtFiling, isJuristicTaxId } from './whtFiling.js'

describe('ภ.ง.ด.3/53 (v1.0.3023)', () => {
  it('splits by payee type, skips salary and other months', () => {
    const certs = [
      { certNo: 'W1', payeeName: 'ช่างแอร์ สมชาย', payeeTaxId: '1-2345-67890-12-3', incomeType: 'service', incomeTypeLabel: 'ค่าจ้างทำของ', paymentDate: '2026-12-10', amountPaid: 10000, taxRate: 3, taxWithheld: 300 },
      { certNo: 'W2', payeeName: 'บริษัท ป้าย จำกัด', payeeTaxId: '0105551234567', incomeType: 'service', paymentDate: '2026-12-05', amountPaid: 20000, taxRate: 3, taxWithheld: 600 },
      { certNo: 'W3', payeeName: 'เจ้าของตึก', payeeTaxId: '', incomeType: 'rent', paymentDate: '2026-12-01', amountPaid: 30000, taxRate: 5, taxWithheld: 1500 },
      { certNo: 'W4', payeeName: 'พนักงาน', payeeTaxId: '1234567890123', incomeType: 'salary', year: 2026, paymentDate: '2026-12-31', amountPaid: 1, taxWithheld: 1 },
      { certNo: 'W5', payeeName: 'เดือนก่อน', payeeTaxId: '1234567890123', incomeType: 'fee', paymentDate: '2026-11-30', amountPaid: 1, taxWithheld: 1 },
    ]
    const f = buildWhtFiling(certs, '2026-12')
    expect(f.count).toBe(3)
    expect(f.pnd53.map(r => r['ชื่อผู้รับเงิน'])).toEqual(['บริษัท ป้าย จำกัด'])
    expect(f.pnd3.map(r => [r['ลำดับ'], r['ชื่อผู้รับเงิน'], r['วันที่จ่าย']])).toEqual([[1, 'เจ้าของตึก', '01/12/2569'], [2, 'ช่างแอร์ สมชาย', '10/12/2569']])
    expect(f.totals).toEqual({ pnd3: { paid: 40000, tax: 1800 }, pnd53: { paid: 20000, tax: 600 } })
    expect(f.missingId).toEqual(['เจ้าของตึก'])
    expect([f.due, f.dueOnline]).toEqual(['07/01/2570', '15/01/2570'])
    expect(isJuristicTaxId('0-1055-51234-56-7')).toBe(true)
  })
})
