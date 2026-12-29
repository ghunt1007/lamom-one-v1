import { describe, it, expect } from 'vitest'
import { taxCash, filingsOf, keyOfFiling } from './taxPaid.js'
import { moneyRows } from './moneyBook.js'
import { journalOf } from './journalBook.js'
import { bankBooks } from './bankBooks.js'
import { upcomingDeadlines } from './taxDeadlines.js'

const E = (key, paidAmount, o = {}) => ({ id: key, key, title: key, status: 'done', paidAmount, paidDate: '2026-12-15', ...o })
describe('ภาษีที่ยื่นแล้ว', () => {
  const taxes = [E('pp30-2026-11', 7000), E('pnd1-2026-11', 500), E('sso-2026-11', 900), E('pp30-2026-10', 5, { status: 'pending' }), E('cert50-2026', 9)]
  it('กระแสเงินสดนับเฉพาะที่ไม่เคยนับ ธนาคารเห็นทุกยอด', () => {
    expect(taxCash(taxes)).toHaveLength(3)
    expect(moneyRows({ taxes }, '2026-12-31').map(r => [r.cat, r.amount])).toEqual([['tax', 7000]])
    expect(bankBooks({ taxes }, '2026-12-31').map(b => b.amount)).toEqual([-7000, -500, -900])
    expect(journalOf({ taxes }, { ym: '2026-12', today: '2026-12-31' }).docs.flatMap(d => d.lines.filter(l => l.dr).map(l => l.acc)).sort()).toEqual(['ssopay', 'vatout', 'whtout'])
  })
  it('กำหนดในปฏิทินตรงกับแบบในหน้าสรุปภาษี', () => {
    expect(filingsOf('pnd3-2026-11')).toEqual(['auto-pnd3-2026-11', 'auto-pnd53-2026-11'])
    expect(keyOfFiling({ type: 'pnd53', period: '2026-11' })).toBe('pnd3-2026-11'); expect(keyOfFiling({ type: 'pp36', period: '2026-11' })).toBe('')
    expect(upcomingDeadlines('2026-12-01', 45).map(x => x.key)).toContain(keyOfFiling({ type: 'pp30', period: '2026-11' }))
  })
})
