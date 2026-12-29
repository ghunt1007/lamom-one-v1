import { describe, it, expect } from 'vitest'
import { readStatement, checkStatement } from './vendorStatement.js'

describe('เทียบใบแจ้งยอดผู้ขาย', () => {
  it('อ่านบรรทัดได้หลายแบบ ข้ามหัวตารางกับยอดรวม', () => {
    const r = readStatement('เลขที่ วันที่ จำนวนเงิน\n1 IV-6901 05/12/2569 1,070.00\n2. IV6902 2,500 บาท\nCN-01 | 2026-12-10 | (300.00)\n6900123 450.50\nรวม 3 ใบ 3,570.00\nขอบคุณครับ')
    expect(r.rows).toEqual([{ no: 'IV-6901', amt: 1070 }, { no: 'IV6902', amt: 2500 }, { no: 'CN-01', amt: -300 }, { no: '6900123', amt: 450.5 }])
    expect(r.bad).toEqual(['ขอบคุณครับ'])
  })
  it('แยกตรง จ่ายแล้ว ยอดต่าง ซ้ำในใบ ไม่มีในระบบ และที่เราค้างเอง', () => {
    const o = [{ id: 'a', billNo: 'IV 1', billAmount: 100 }, { id: 'b', billNo: 'IV-2', billAmount: 200, paidDate: '2026-12-01' }, { id: 'c', billNo: 'IV-3', billAmount: 300 }, { id: 'd', billNo: 'IV-4', billAmount: 400 }, { id: 'e', amount: 555, title: 'ยาง' }]
    const s = checkStatement([{ no: 'IV-1', amt: 100 }, { no: 'IV-2', amt: 200 }, { no: 'IV-3', amt: 350 }, { no: 'iv1', amt: 100 }, { no: 'IV-9', amt: 555 }], o)
    expect([s.ok, s.paid, s.diff, s.twice, s.unknown, s.ours].map(l => l.length)).toEqual([1, 1, 1, 1, 1, 1])
    expect(s.pay).toBe(100); expect(s.unknown[0].guess.id).toBe('e'); expect(s.ours[0].id).toBe('d')
  })
})
