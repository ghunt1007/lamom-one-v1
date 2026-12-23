import { it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { custAsk, custAskLine } from './custAsk.js'
import { payAskName } from './payAsk.js'
import { docAskSpec, finDocsWhoAnswer } from './docAsk.js'
import { parseOpsSpec, approvalsAnswer } from './opsQuestions.js'
import { DOC_CATEGORIES } from './docReader.js'
it('คำที่เซลส์พิมพ์จริง → คำสั่งที่มีอยู่', () => {
  const T = {
    'ใครยื่นไฟแนนซ์แล้วยังไม่รู้ผล': 'ใครรอผลไฟแนนซ์', 'ใครจองแล้วแต่ยังไม่โอน': 'ใครยังไม่จ่ายเงินจอง', 'คู่แข่งลดราคาเท่าไหร่': 'โปรคู่แข่ง',
    'ลูกค้าเทียบกับ BYD มีใครบ้าง': 'หาโน้ตลูกค้าว่า BYD', 'มานะเทียบกับ BYD อยู่': 'จด มานะ เทียบกับ BYD อยู่', 'ผ่อนเดือนละหมื่นห้าได้รุ่นไหน': 'ผ่อนเดือนละ 15000 ได้รุ่นไหน',
  }
  for (const [a, b] of Object.entries(T)) expect(normalizeQuery(a), a).toBe(b)
  for (const t of ['S05 เทียบกับ BYD Atto 3', 'ราคาเทียบกับ BYD']) expect(normalizeQuery(t), t).not.toMatch(/^จด/)
})
it('ถามรายคน: ส่วนลด / เคยเสนอเท่าไหร่ / จ่ายเงินจอง', () => {
  expect(custAsk(normalizeQuery('อนุมัติส่วนลดมานะหรือยัง'))).toEqual({ who: 'มานะ', topic: 'discreq' })
  expect(custAsk('มานะเคยได้ใบเสนอเท่าไหร่')).toEqual({ who: 'มานะ', topic: 'quote' })
  expect(payAskName('มานะจ่ายเงินจองแล้วเท่าไหร่')).toBe('มานะ')
  expect(custAskLine('discreq', { neg: { discount: 10000, status: 'approved', model: 'S07' } })).toContain('10,000')
  expect(custAskLine('discreq', { c: { firstName: 'มานะ' } })).toContain('ขอส่วนลด มานะ')
})
it('สลิปวันนี้ใช้ประเภทเอกสารที่มีจริง · เอกสารครบยังไม่ยื่น · ส่วนลดรออนุมัติ', () => {
  for (const t of ['สลิปวันนี้', 'ใครโอนเงินมาวันนี้', 'วันนี้มีสลิปเข้ากี่ใบ']) { const c = docAskSpec(normalizeQuery(t))?.cat; expect(DOC_CATEGORIES[c], t).toBeTruthy() }
  expect(docAskSpec('ใครเอกสารครบแล้วยังไม่ยื่น')).toEqual({ kind: 'findocswho', ready: true })
  expect(finDocsWhoAnswer([], { ready: true }).text).toContain('✅')
  expect(parseOpsSpec('ส่วนลดรออนุมัติ')).toEqual({ kind: 'approvals', only: 'discount' })
  const r = approvalsAnswer({ only: 'discount', discounts: [{ status: 'pending', customer: 'มานะ', discount: 5000 }], leaves: [{ status: 'pending' }] })
  expect(r.n).toBe(1); expect(r.text).toContain('มานะ')
})
import { parseLamiCommand } from './lamiCommands.js'
it('LAMI สั่งงานลูกค้า: นัดโทรกลับ เพื่อนลูกค้า โอนให้เซลส์ โทรไม่ติด', () => {
  const cs = [{ id: '1', firstName: 'มาลี', lastName: 'ดี', phone: '0811111111', assignedTo: 'นิด ใจงาม', interestedModel: 'S07' }, { id: '2', firstName: 'ก้อง', phone: '0822222222', assignedTo: 'สมชาย มากมี' }]
  const run = q => parseLamiCommand(normalizeQuery(q), cs, '2026-12-24')
  expect(run('มาลีบอกให้โทรไปใหม่')[0]).toMatchObject({ kind: 'fu', dueDate: '2026-12-25' })
  expect(['2026-12-24', '2026-12-25']).toContain(run('มาลีให้โทรกลับบ่าย 3')[0].dueDate)
  expect(run('มาลีเลื่อนนัดเป็นวันอาทิตย์')[0]).toMatchObject({ kind: 'move', dueDate: '2026-12-27' })
  expect(run('โอนมาลีให้สมชายดูแล')[0]).toMatchObject({ kind: 'assign', to: 'สมชาย มากมี' })
  expect(run('โทรหามาลีไม่ติด')[0]).toMatchObject({ kind: 'log', contacted: false })
  expect(run('เพื่อนมาลีสนใจ S07 0891112222')[0]).toMatchObject({ kind: 'lead', name: 'เพื่อนมาลี' })
  expect(run('มาลีจองวันนี้')[0].kind).toBe('book')
})
