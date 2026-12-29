import { it, expect } from 'vitest'
import { accountantPack } from './accountantPack.js'

const raw = {
  sales: [{ id: 's1', date: '2026-11-10', delivered: true, salePrice: 1070000, cost: 963000, custName: 'ก', brand: 'DEEPAL' }, { id: 's2', date: '2026-12-01', delivered: true, salePrice: 500000, cost: 1 }],
  claims: [{ id: 'c1', status: 'approved', date: '2026-11-05', amount: 500, desc: 'น้ำมัน', cat: 'fuel', staffName: 'วิภา' }],
  payroll: [{ staffName: 'วิภา', month: '2026-11', status: 'paid', base: 15000, ot: 500, allowance: 1000, deductions: 0, deduction: 100, ssf: 750 }, { staffName: 'กมล', month: '2026-11', status: 'pending', base: 9000 }],
}
const pack = accountantPack(raw, { ym: '2026-11', today: '2026-12-29', certs: [{ paymentDate: '2026-11-03', payeeName: 'ช่าง', amountPaid: 1000, taxWithheld: 30 }], bank: [{ date: '2026-11-04', desc: 'โอน', amount: 99 }, { date: '2026-11-04', desc: 'จับแล้ว', amount: 1, matched: 'x' }] })
const sheet = n => pack.sheets.find(s => s.name === n)?.data

it('แต่ละแผ่นเป็นของเดือนที่เลือก ยอดรวมถูก', () => {
  expect(sheet('ภาษีขาย')).toHaveLength(2)
  expect(sheet('ภาษีขาย')[1]).toMatchObject({ 'ชื่อผู้ซื้อ': 'รวม', 'ภาษีมูลค่าเพิ่ม': 70000 })
  expect(sheet('เงินเดือน').at(-1)).toMatchObject({ 'ชื่อ': 'รวม', 'เงินเดือน': 15000 })
  expect(sheet('ธนาคารยังไม่จับคู่')).toHaveLength(1)
  expect(sheet('ไม่มีใบเสร็จ')[0]).toMatchObject({ 'วันที่': '05/11/2569', 'บาท': 500 })
  expect(sheet('ภ.ง.ด.53')).toBeUndefined()
  // 1,070,000 − 963,000 − 500 − (15,000 + 500 + 1,000 + 750)
  expect(sheet('สรุปและที่ยังขาด').find(r => r['รายการ'].startsWith('กำไร'))['บาท']).toBe(89250)
})
it('บอกสิ่งที่ยังขาด', () => {
  const t = pack.todo.join('|')
  for (const w of ['ไม่มีใบเสร็จ 1', 'ยังไม่กดจ่าย 1', 'เลขผู้เสียภาษี 1', 'ยังไม่จับคู่ 1']) expect(t).toContain(w)
  expect(accountantPack({}, { ym: '2026-11', today: '2026-12-29' }).todo).toContain('ยังไม่ได้นำเข้ารายการธนาคารของเดือนนี้')
})
