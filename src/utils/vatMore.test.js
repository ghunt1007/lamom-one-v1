import { describe, it, expect } from 'vitest'
import { moreIncome, moreVat, moreOf } from './vatMore.js'
import { journalOf } from './journalBook.js'
import { vatAnswer } from './opsQuestions.js'
const data = { jobs: [{ jobNo: 'JC-1', status: 'done', doneAt: '2026-12-03', labor: 1070, customer: 'ก' }, { status: 'waiting', labor: 9 }], shop: [{ id: 's', total: 200, createdAt: '2026-12-04T03:00:00Z' }, { id: 'x', total: 5, cancelled: true, createdAt: '2026-12-04' }], used: [{ id: 'u', status: 'sold', sold: 107000, soldDate: '2026-11-30' }], sales: [{ financeCo: 'กสิกร', commPaidDate: '2026-12-09', commPaidAmount: 1000 }] }
describe('ภาษีขายของรายได้อื่น', () => {
  const inc = moreIncome(data), cfg = { service: 'in', shop: 'out', used: 'no' }
  it('นับเฉพาะประเภทที่ร้านบอกแล้ว', () => {
    expect(inc.map(i => i.kind)).toEqual(['service', 'shop', 'used', 'comm'])
    expect(moreVat(inc, cfg)).toMatchObject([{ id: 'JC-1', amount: 1000, vat: 70, who: 'ก' }, { amount: 200, vat: 14 }]); expect(moreVat(inc)).toEqual([])
    expect(moreOf(inc, cfg, '2026-12')).toMatchObject([{ kind: 'service', sum: 1070, mode: 'in' }, { kind: 'shop' }, { kind: 'comm', mode: '' }])
  })
  it('LAMI รวมรายได้อื่นเมื่ออ่านได้ และบอกเมื่อไม่รวม', () => {
    const a = { sales: [{ date: '2026-12-02', salePrice: 1070 }], today: '2026-12-29' }
    expect(vatAnswer({ ...a, more: moreVat(inc, cfg) }).text).toContain('154'); expect(vatAnswer(a).text).toContain('ยังไม่รวมงานซ่อม')
  })
  it('สมุดรายวันแยกภาษีขายตามที่ตั้ง', () => {
    const j = v => journalOf({ payments: [{ id: 'p', time: '2026-12-03T03:00:00Z', desc: 'ค่าซ่อม', amount: 1070 }] }, { ym: '2026-12', today: '2026-12-29', vat: v }).docs[0].lines
    expect(j({ service: 'in' })).toContainEqual({ acc: 'vatout', dr: 0, cr: 70 }); expect(j({})).toHaveLength(2)
  })
})
