import { describe, it, expect } from 'vitest'
import { bankChain, chainsByAcct, acctOf } from './bankChain.js'
import { bankRows } from './bankCsv.js'

const mk = (open, ...l) => { let b = open; return l.map(([date, amount]) => ({ date, amount, balance: Math.round((b += amount) * 100) / 100 })) }
const full = mk(1000, ['2026-12-01', 500], ['2026-12-01', -200.25], ['2026-12-01', 200.25], ['2026-12-01', -200.25], ['2026-12-03', 700], ['2026-12-05', -50], ['2026-12-05', -50])
describe('v1.0.3366 รายการเดินบัญชีครบไหม', () => {
  it('ครบ ไม่ว่าเรียงเก่าก่อน ใหม่ก่อน หรือสลับ', () => {
    for (const l of [full, [...full].reverse(), [...full].sort((a, b) => a.amount - b.amount)])
      expect(bankChain(l)).toMatchObject({ gaps: [], from: '2026-12-01', to: '2026-12-05' })
    expect(bankChain(full)).toMatchObject({ open: 1000, close: 1899.75 })
    expect(bankChain([...full].reverse()).close).toBe(1899.75)
  })
  it('ขาดรายการกลางไฟล์ บอกช่วงวันและยอดสุทธิที่หายไป', () => {
    const miss = full.filter(r => r.date !== '2026-12-03')
    for (const l of [miss, [...miss].reverse()]) expect(bankChain(l).gaps).toEqual([{ from: '2026-12-01', to: '2026-12-05', diff: 700 }])
  })
  it('ไม่มียอดคงเหลือ = ไม่ตรวจ ไม่เดา', () => {
    expect(bankChain([{ date: '2026-12-01', amount: 5 }])).toBeNull()
    expect(bankChain([full[0], { date: '2026-12-02', amount: 5 }])).toBeNull()
    expect(bankChain([])).toBeNull()
  })
  it('แยกตามบัญชี สองบัญชีไม่ปนกัน', () => {
    const r = chainsByAcct([...full.map(x => ({ ...x, acct: '1234' })), ...mk(9, ['2026-12-02', 1], ['2026-12-04', 1]).map(x => ({ ...x, acct: '9999' })), { date: '2026-12-02', amount: 3 }])
    expect(r.map(x => [x.acct, x.gaps.length])).toEqual([['1234', 0], ['9999', 0]])
  })
  it('สุ่ม 300 ชุด: ไฟล์ครบไม่เคยเตือนผิด', () => {
    let s = 7; const rnd = n => (s = s * 16807 % 2147483647) % n
    for (let k = 0; k < 300; k++) {
      const l = mk(rnd(50) * 100, ...Array.from({ length: 2 + rnd(12) }, (_, i) => [`2026-12-0${1 + Math.floor(i / 3)}`, (rnd(7) - 3 || 1) * 100]))
      expect(bankChain(k % 2 ? l : [...l].reverse()).gaps, JSON.stringify(l)).toEqual([])
    }
  })
  it('สุ่ม 300 ชุด: ตัดแถวกลางออก บอกยอดที่หายถูก', () => {
    let s = 11; const rnd = n => (s = s * 16807 % 2147483647) % n
    for (let k = 0; k < 300; k++) {
      const l = mk(1000, ...Array.from({ length: 12 }, (_, i) => [`2026-12-0${1 + Math.floor(i / 3)}`, rnd(90000) / 100 + 1])), cut = 1 + rnd(10), r = bankChain(l.filter((_, i) => i !== cut))
      expect(r.gaps).toHaveLength(1); expect(r.gaps[0].diff).toBeCloseTo(l[cut].amount, 2)
    }
  })
  it('อ่านยอดคงเหลือและเลขบัญชีจากไฟล์', () => {
    const t = [['ธนาคารทดสอบ'], ['เลขที่บัญชี 123-4-56789-0'], ['วันที่', 'รายการ', 'ถอน', 'ฝาก', 'ยอดคงเหลือ (บาท)'], ['05/12/2569', 'รับโอน', '', '1,500.50', '9,000.00']]
    expect(acctOf(t)).toBe('7890')
    expect(bankRows(t)).toEqual([{ date: '2026-12-05', desc: 'รับโอน', amount: 1500.5, balance: 9000 }])
    expect(acctOf([['เลขที่บัญชี', 'xxx-x-x5678-9']])).toBe('6789')
    expect(acctOf([['วันที่ 01/12/2569 - 31/12/2569']])).toBe('')
  })
})
