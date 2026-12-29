import { describe, it, expect } from 'vitest'
import { shopPosition } from './shopPosition.js'
const T = '2026-12-29'
describe('ฐานะร้าน', () => {
  const base = { cash: 500000, stock: { total: 2000000, rows: [1, 2], noCost: 1 }, parts: [{ qty: 2, unitCost: 100 }, { qty: 3 }, { qty: 0 }], owed: { total: 100000 }, debts: [{ amount: 5000 }], loans: [{ status: 'approved', amount: 6000, installments: 6, paidInstallments: 1 }, { status: 'pending', amount: 9000, installments: 3 }],
    open: { sums: { 'เงินจองรับล่วงหน้า': 30000, 'เจ้าหนี้ผู้ขาย': 40000, 'ลูกหนี้ไฟแนนซ์': 99999 } }, floor: [{ status: 'active', principal: 900000 }, { status: 'paid', principal: 1 }, { kind: 'settings', status: 'settings', principal: 5 }], payoffs: [{ amt: 70000 }], rights: { owed: 4000 } }
  it('รวมของที่มี หัก หนี้ และแยกเงินของลูกค้า', () => {
    const p = shopPosition(base, T)
    expect(p.haveSum).toBe(500000 + 2000000 + 200 + 105000 + 5000); expect(p.oweSum).toBe(30000 + 40000 + 900000 + 70000 + 4000); expect(p.net).toBe(p.haveSum - p.oweSum)
    expect(p.theirs).toBe(30000); expect(p.own).toBe(470000); expect(p.gaps).toEqual(['รถในสต็อก 1 คันยังไม่ใส่ต้นทุน', 'อะไหล่ 1 รายการยังไม่ใส่ต้นทุน'])
    expect(p.have[0].label).toBe('รถในสต็อก')
  })
  it('ไม่รู้ยอดเงิน = ไม่สรุปมูลค่าร้าน', () => {
    const p = shopPosition({ ...base, cash: null, missing: ['ทรัพย์สิน'] }, T)
    expect(p.net).toBe(null); expect(p.own).toBe(null); expect(p.gaps[0]).toContain('ทรัพย์สิน'); expect(p.gaps[1]).toContain('ยอดเงินยกมา')
  })
  it('เงินสดติดลบก็ยังแสดง', () => expect(shopPosition({ cash: -500 }, T)).toMatchObject({ haveSum: -500, net: -500 }))
})
import { positionText } from './shopPosition.js'
import { moneyAsk } from './moneyAsk.js'
describe('รายการกรอกเองและคำถาม', () => {
  it('กรอกเอง', () => {
    const p = shopPosition({ cash: 100, extra: [{ id: 'a', side: 'owe', name: 'เงินกู้ธนาคาร', amount: 40, asOf: T }, { id: 'b', side: 'have', name: 'ประกันค่าเช่า', amount: 10 }, { id: 'c', side: 'owe', amt: 0 }] }, T)
    expect(p.net).toBe(70); expect(p.owe).toMatchObject([{ extra: 'a', note: 'กรอกเอง ณ 29/12/2569' }]); expect(positionText(p)).toContain('เหลือประมาณ ฿70')
  })
  it('จับคำถาม', () => {
    for (const q of ['ฐานะการเงินร้านเป็นยังไงบ้าง'.replace('ยังไงบ้าง', 'ไง'), 'ฐานะร้านวันนี้', 'เงินลูกค้าในบัญชีเท่าไหร่', 'ร้านเป็นหนี้เท่าไหร่', 'เงินในบัญชีใช้ได้จริงเท่าไหร่']) expect([q, moneyAsk(q)?.kind]).toEqual([q, 'position'])
    for (const q of ['เงินในบัญชีเหลือเท่าไหร่', 'ใครค้างเงินร้านบ้าง', 'ลูกค้าเป็นหนี้ร้านเท่าไหร่']) expect(moneyAsk(q)?.kind).not.toBe('position')
  })
})
import { paidStock, bankCheck } from './shopPosition.js'
describe('เงินในบัญชีที่อาจไม่ตรงของจริง', () => {
  it('รถที่ไม่ได้กู้มาซื้อ นับเฉพาะที่เข้าหลังตั้งยอดยกมา', () => {
    const r = (vin, inDay, cost, kind = 'รถใหม่') => ({ vin, inDay, cost, kind }), stock = { rows: [r('A1', '2026-12-10', 5), r('B2', '2026-12-11', 7), r('C3', '2026-11-01', 9), r('กก 1', '2026-12-12', 3, 'รถมือสอง'), r('D4', '', 8)], total: 32 }
    const p = paidStock(stock, [{ status: 'active', vin: 'a-1' }, { status: 'paid', vin: 'B2' }], '2026-12-01')
    expect(p).toEqual({ count: 2, total: 10 }); expect(shopPosition({ cash: 1, paid: p }, T).gaps[0]).toContain('2 คัน'); expect(paidStock(stock, [], '')).toBe(null)
  })
  it('เทียบกับธนาคารวันเดียวกัน บัญชีที่ปิดคนละวันไม่เดา', () => {
    expect(bankCheck([{ to: '2026-12-28', close: 100 }, { to: '2026-12-28', close: 50 }], () => 120)).toEqual({ date: '2026-12-28', bal: 150, calc: 120, diff: 30 })
    expect(bankCheck([{ to: '2026-12-28', close: 100 }, { to: '2026-12-20', close: 50 }], () => 120)).toBe(null); expect(bankCheck([], () => 1)).toBe(null)
    expect(shopPosition({ cash: 1, bank: { date: '2026-12-28', bal: 150, calc: 120, diff: 30 } }, T).gaps[0]).toContain('฿30')
  })
})
