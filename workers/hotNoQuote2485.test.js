import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { lineOpsAnswer } from './lineOps.js'
import { parseOpsSpec, noQuoteAnswer } from '../src/utils/opsQuestions.js'

const customers = [
  { id: 'a', firstName: 'วิภา', temperature: 'hot', stage: 'lead', interestedModel: 'S07', assignedTo: 'เอ' },
  { id: 'b', firstName: 'มานี', temperature: 'warm', stage: 'lead', assignedTo: 'เอ' },
  { id: 'c', firstName: 'ปิติ', temperature: 'hot', stage: 'pp', assignedTo: 'บี' },
]
describe('ลูกค้า hot ที่ยังไม่มีใบเสนอราคา (v1.0.2485)', () => {
  it('routes with hot flag in LAMI + LINE', () => {
    for (const q of ['ลูกค้า hot คนไหนยังไม่มีใบเสนอราคา', 'ลูกค้าฮอตที่ยังไม่ได้ออกใบเสนอมีใครบ้าง']) {
      expect(parseOpsSpec(q)).toMatchObject({ kind: 'noquote', hot: true })
      expect(parseLineCommand(q)).toMatchObject({ type: 'ops', kind: 'noquote', spec: { hot: true } })
    }
    expect(parseOpsSpec('ลูกค้าคนไหนยังไม่ได้ทำใบเสนอราคา')?.hot).toBeUndefined()
  })
  it('lists only hot customers without a quote', () => {
    const r = noQuoteAnswer(customers, [{ customerId: 'c', customerName: 'ปิติ' }], { hot: true })
    expect(r.n).toBe(1)
    expect(r.text).toContain('🔥 ลูกค้า HOT ที่ยังไม่มีใบเสนอราคา 1 คน')
    expect(r.text).toContain('ออกใบเสนอ วิภา S07')
    expect(r.text).not.toContain('มานี')
    expect(noQuoteAnswer(customers, [], {}).n).toBe(3)
  })
  it('LINE answer respects seller filter', () => {
    const txt = lineOpsAnswer('noquote', { hot: true }, { customers, quotations: [] }, '2026-12-20', (rec, who) => rec[who] === 'บี')
    expect(txt).toContain('ปิติ')
    expect(txt).not.toContain('วิภา')
  })
})
