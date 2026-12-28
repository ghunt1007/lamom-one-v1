import { describe, it, expect } from 'vitest'
import { parseOpsSpec, debtAnswer, cashDayAnswer, customOpenAnswer } from './opsQuestions.js'
import { chatTopicsAnswer } from './chatTopics.js'
import { parseLineCommand } from '../../workers/daily-report.js'
import { LINE_OPS } from '../../workers/lineOps.js'
const T = '2026-12-28'
const inv = { id: 'i1', type: 'invoice', no: 'INV-1', custName: 'มาลี', items: [{ desc: 'x', qty: 1, price: 1000, vat: 7 }], dueDate: '2026-12-20', status: 'draft' }
describe('ถามเรื่องเงินหน้าร้าน (3286)', () => {
  it('แยกคำถาม', () => {
    for (const [q, want] of [['มีเงินรอเก็บเท่าไหร่', { kind: 'debt' }], ['ใบแจ้งหนี้ที่ยังไม่จ่าย', { kind: 'debt', inv: true }], ['วันนี้รับเงินไปเท่าไหร่', { kind: 'cashday', prev: false }], ['เมื่อวานเก็บเงินได้เท่าไหร่', { kind: 'cashday', prev: true }],
      ['งานแต่งรถค้างกี่งาน', { kind: 'customopen' }], ['ลูกค้าถามเรื่องอะไรบ่อย', { kind: 'chattopics' }], ['คำถามที่ลูกค้าถามบ่อย', { kind: 'chattopics' }], ['คู่แข่งราคาเท่าไหร่', { kind: 'rivalbrands' }], ['ลูกค้าที่บ้านอยู่ไกล', { kind: 'custgroup', by: 'areatop' }]]) expect(parseOpsSpec(q), q).toMatchObject(want)
    expect(parseOpsSpec('มาลีรับเงินคืนวันนี้')?.kind).not.toBe('cashday')
    expect(parseLineCommand('วันนี้รับเงินไปเท่าไหร่')).toMatchObject({ kind: 'cashday' })
    for (const k of ['debt', 'cashday']) expect(LINE_OPS[k].ownerOnly).toBe(true)
  })
  it('ใบแจ้งหนี้ค้างต้องไม่ถูกตอบว่าไม่มี', () => {
    const r = debtAnswer([{ customer: 'ก', amount: 500, dueDate: '2026-12-01', status: 'current' }], T, { invoices: [inv] })
    expect(r.n).toBe(2); expect(r.text).toContain('INV-1'); expect(r.text).toContain('฿1,570')
    expect(debtAnswer([], T, { invoices: [inv], inv: true }).text).toContain('ใบแจ้งหนี้ที่ยังไม่ได้เงิน 1')
  })
  it('รับเงินวันนี้แยกช่องทาง', () => {
    const t = cashDayAnswer({ payments: [{ customer: 'ก', amount: 100, method: 'cash', time: T + 'T03:00:00Z' }, { customer: 'ข', amount: 50, method: 'transfer', time: T + 'T04:00:00Z' }] }, { day: T }).text
    expect(t).toContain('฿150'); expect(t).toContain('เงินสด ฿100')
  })
  it('งานแต่งรถและเรื่องที่ถามบ่อย', () => {
    expect(customOpenAnswer([{ status: 'installing', customerName: 'ก', installDate: '2026-12-20', items: [{ name: 'ฟิล์ม' }] }, { status: 'delivered' }], T).text).toContain('เลยวันแล้ว')
    const m = (threadId, text, x = {}) => ({ threadId, text, direction: 'in', at: T, ...x })
    const r = chatTopicsAnswer([m('a', 'ราคาเท่าไหร่'), m('a', 'ลดได้ไหม'), m('b', 'ผ่อนกี่งวด ราคาด้วย'), m('b', 'โปรอะไร', { direction: 'out' })], { today: T, dayOf: d => d })
    expect(r.text).toContain('1. ราคา ส่วนลด โปร 2 แชต'); expect(r.text).toContain('จาก 2 แชต')
  })
})
