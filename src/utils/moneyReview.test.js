import { describe, it, expect } from 'vitest'
import { spendItems, sameText, doublesOf, doublesIn, missingRegular, monthDrivers, closeLines, closeDiff } from './moneyReview.js'

const claim = (id, date, amount, x = {}) => ({ id, date, amount, cat: 'other', staffName: 'วิภา', desc: 'ค่าป้ายหน้าร้าน', status: 'approved', ...x })
const rent = (ym, amount = 30000) => ({ id: 'r' + ym, type: 'expense', cat: 'rent', date: ym + '-05', amount, desc: 'ค่าเช่าโชว์รูม' })

describe('จ่ายซ้ำ', () => {
  it('ใบเบิกกับเงินสดย่อยเรื่องเดียวกัน ยอดเท่ากัน', () => {
    const all = spendItems({ claims: [claim('a', '2026-12-03', 2500)], petty: [{ id: 'p', type: 'out', amount: 2500, time: '2026-12-05T03:00:00Z', desc: 'ป้ายหน้าร้าน', by: 'กมล', status: 'approved' }] })
    expect(doublesOf(all[0], all).map(x => x.id)).toEqual(['p'])
    expect(doublesIn(all, '2026-12')).toHaveLength(1)
  })
  it('ยอดเท่ากันแต่คนละเรื่องคนละคน ไม่เตือน', () => {
    const all = spendItems({ claims: [claim('a', '2026-12-03', 500), claim('b', '2026-12-03', 500, { staffName: 'กมล', desc: 'ค่าแท็กซี่ไปขนส่ง', cat: 'transport' })] })
    expect(doublesIn(all, '2026-12')).toEqual([])
  })
  it('ใบที่ไม่อนุมัติหรือลบแล้วไม่นับ', () => expect(spendItems({ claims: [claim('a', '2026-12-03', 5, { status: 'rejected' }), claim('b', '2026-12-03', 5, { deleted: true })] })).toEqual([]))
  it('ห่างเกิน 7 วันไม่เตือน', () => { const all = spendItems({ claims: [claim('a', '2026-12-01', 500), claim('b', '2026-12-09', 500)] }); expect(doublesIn(all, '2026-12')).toEqual([]) })
  it('เติมน้ำมันยอดเดิมทุกสัปดาห์เป็นปกติ แต่สองใบวันเดียวกันยังเตือน', () => {
    const fuel = (id, d) => claim(id, d, 500, { cat: 'fuel', desc: 'เติมน้ำมันรถทดลองขับ' })
    const weekly = ['01', '07', '13', '19'].map((d, i) => fuel('f' + i, '2026-12-' + d))
    expect(doublesIn(spendItems({ claims: weekly }), '2026-12')).toEqual([])
    expect(doublesIn(spendItems({ claims: [...weekly, fuel('x', '2026-12-19')] }), '2026-12')).toHaveLength(1)
  })
  it('sameText ข้อความสั้นเกินไปไม่ตัดสิน', () => { expect(sameText('ก', 'ก')).toBe(false); expect(sameText('ค่าป้ายหน้าร้าน', 'ป้าย หน้าร้าน')).toBe(true) })
})

describe('ค่าใช้จ่ายประจำที่ยังไม่ลง', () => {
  const raw = { manual: [rent('2026-09'), rent('2026-10'), rent('2026-11')] }
  it('เดือนที่จบแล้วไม่มีค่าเช่า', () => expect(missingRegular(raw, '2026-12', '2027-01-03')).toMatchObject([{ cat: 'rent', usual: 30000, day: 5 }]))
  it('เดือนนี้ยังไม่ถึงวันที่เคยลง ไม่เตือน', () => { expect(missingRegular(raw, '2026-12', '2026-12-05')).toEqual([]); expect(missingRegular(raw, '2026-12', '2026-12-06')).toHaveLength(1) })
  it('มีไม่ครบ 3 เดือน หรือยอดไม่นิ่ง ไม่ถือว่าประจำ', () => {
    expect(missingRegular({ manual: raw.manual.slice(1) }, '2026-12', '2027-01-03')).toEqual([])
    expect(missingRegular({ manual: [rent('2026-09', 1000), rent('2026-10', 9000), rent('2026-11', 30000)] }, '2026-12', '2027-01-03')).toEqual([])
  })
  it('ลงแล้วไม่เตือน', () => expect(missingRegular({ manual: [...raw.manual, rent('2026-12')] }, '2026-12', '2027-01-03')).toEqual([]))
})

describe('อะไรทำให้ยอดต่างไป', () => {
  const m = (ym, amount) => ({ id: 'm' + ym, type: 'expense', cat: 'marketing', date: ym + '-10', amount, desc: 'บูธห้าง' })
  const raw = { manual: [m('2026-09', 10000), m('2026-10', 10000), m('2026-11', 10000), m('2026-12', 45000)] }
  it('บอกหมวด ส่วนต่าง และรายการใหญ่สุด', () => expect(monthDrivers(raw, '2026-12', '2027-01-02')[0]).toMatchObject({ cat: 'marketing', avg: 10000, diff: 35000, top: 'บูธห้าง 45,000 บาท' }))
  it('เดือนที่ยังไม่จบไม่บอกว่าลดลง', () => expect(monthDrivers({ manual: raw.manual.slice(0, 3) }, '2026-12', '2026-12-08')).toEqual([]))
  it('ข้อมูลเก่าไม่ครบ ไม่เทียบ', () => expect(monthDrivers({ manual: raw.manual.slice(2) }, '2026-12', '2027-01-02')).toEqual([]))
})

it('pendingDoubles เตือนเฉพาะใบที่รออนุมัติ และขึ้นในข้อความไลน์', async () => {
  const { pendingDoubles } = await import('./moneyReview.js'), { pendingItemsText } = await import('./approvals.js')
  const claims = [{ id: 'aaaaa1', amount: 500, date: '2026-12-02', staffName: 'วิภา', desc: 'ค่าน้ำมันรถ', status: 'pending' }], petty = [{ id: 'p1', type: 'out', amount: 500, time: '2026-12-01T03:00:00Z', by: 'วิภา', desc: 'ค่าน้ำมันรถ', status: 'approved' }]
  const w = pendingDoubles({ claims, petty })
  expect(w).toEqual({ 'expense_claims/aaaaa1': 'อาจซ้ำกับเงินสดย่อย วิภา 01/12/2569' })
  expect(pendingItemsText('expense', claims, { warn: w })).toContain('⚠️ อาจซ้ำกับเงินสดย่อย')
})

describe('ปิดงบแล้วอะไรเปลี่ยน', () => {
  const p = { revenue: 900, cogs: 700, other: 0, wages: 50, opexBy: [['ค่าเช่า', 30]] }
  it('บอกบรรทัดที่เปลี่ยนแม้กำไรเท่าเดิม', () => {
    const was = closeLines(p), now = closeLines({ ...p, revenue: 910, opexBy: [['ค่าเช่า', 30], ['น้ำมัน', 10]] })
    expect(closeDiff(was, now).map(x => [x.label, x.diff])).toEqual([['ขายรถ', 10], ['น้ำมัน', -10]])
  })
  it('งบที่ปิดก่อนมีการเก็บบรรทัด ไม่บอกมั่ว', () => expect(closeDiff(undefined, closeLines(p))).toEqual([]))
})
