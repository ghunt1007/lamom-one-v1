import { describe, it, expect } from 'vitest'
import { guessOther, otherPlan, otherCash, othersFor, typedAlready } from './bankOther.js'
import { suggestMatches } from './bankMatch.js'

describe('เงินธนาคารที่ไม่มีใบ', () => {
  const T = (id, amount, desc) => ({ id, amount, desc, date: '2026-12-10', matched: null })
  it('เดาเฉพาะค่าธรรมเนียมและดอกเบี้ยรับที่ชัด', () => {
    expect([T(1, -200, 'ค่าธรรมเนียมรายเดือน'), T(2, 35.5, 'ดอกเบี้ยเงินฝาก'), T(3, -8000, 'ดอกเบี้ยเงินกู้'), T(4, -50000, 'ค่าธรรมเนียมโอนบ้าน'), T(5, -100, 'coffee')].map(guessOther)).toEqual(['fee', 'intin', '', '', ''])
  })
  it('ไม่แย่งรายการที่มีคู่แล้ว และลงเงินให้ถูกฝั่ง', () => {
    const a = T('a', -200, 'ค่าธรรมเนียม'), b = T('b', -30, 'ค่าธรรมเนียม')
    expect(otherPlan([a, b], { sure: [{ t: a }] }).map(x => x.t.id)).toEqual(['b'])
    expect(otherCash(b, 'fee')).toMatchObject({ type: 'expense', amount: 30, bankTxnId: 'b' }); expect(otherCash(b, 'own')).toBeNull()
    expect(othersFor(-1).map(x => x[0])).toEqual(['fee', 'intout', 'own', 'none'])
    expect(typedAlready([{ type: 'expense', amount: 5850, date: '2026-12-01' }], -5850, '2026-12-10')).toBeTruthy()
  })
  it('บิลผู้ขายที่ค้างจ่ายจับกับเงินออกหลังวันบิลได้', () => {
    const r = suggestMatches([{ ...T('p', -5850, 'โอนไป บจก เคมีภัณฑ์'), date: '2026-12-20' }], [{ id: 'po', kind: 'bill', amount: -5850, date: '2026-12-01', name: 'บริษัท เคมีภัณฑ์ จำกัด' }])
    expect(r.sure).toHaveLength(1)
  })
})
