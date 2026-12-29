import { it, expect } from 'vitest'
import { exitClear, sameStaff } from './exitClear.js'
const who = { name: 'กมล ดีใจ', nickname: 'โอ', others: [{ name: 'กมล ดีใจ' }, { name: 'วิภา สุข', nickname: 'แอน' }] }
it('รวมของที่ค้างกับคนที่ลาออก', () => {
  const r = exitClear(who, { customers: 3, keys: [{ status: 'checked_out', holder: 'กมล', vehicle: 'S07' }, { status: 'in_cabinet', holder: 'กมล' }], loans: [{ status: 'approved', staff: 'กมล ดีใจ', amount: 6000, installments: 6, paidInstallments: 1 }], claims: [{ status: 'approved', staffName: 'คุณกมล ดีใจ', amount: 500 }, { status: 'paid', staffName: 'กมล', amount: 9 }], petty: [] })
  expect(r.map(x => x.icon)).toEqual(['👥', '🔑', '💸', '🧾'])
  expect(r[2].text).toContain('5,000'); expect(r[3].text).toContain('500')
  expect(exitClear(who, {})).toEqual([])
})
it('ชื่อหน้าซ้ำกับคนอื่น ไม่เดา', () => {
  expect(sameStaff('กมล', { ...who, others: [...who.others, { name: 'กมล ใจกล้า' }] })).toBe(false)
  expect(sameStaff('โอ', who)).toBe(true)
})
it('ทรัพย์สินร้านที่คนลาออกยังถืออยู่ ไม่นับชิ้นที่ขายไปแล้ว', () => {
  const r = exitClear(who, { assets: [{ name: 'โน้ตบุ๊ก', holder: 'กมล ดีใจ' }, { name: 'มือถือเก่า', holder: 'กมล ดีใจ', disposeDate: '2026-01-01' }] })
  expect(r).toHaveLength(1); expect(r[0].text).toContain('1 ชิ้น: โน้ตบุ๊ก')
})
