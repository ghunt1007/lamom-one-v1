import { it, expect } from 'vitest'
import { salesAlias } from './salesPhrase.js'
import { custAsk } from './custAsk.js'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'

it('ถามเอกสารทั่วไปใน LAMI ไม่ถูกแปลงเป็นเอกสารที่ลูกค้าขาด', () => {
  for (const [q, what] of [['ซื้อสดใช้เอกสารอะไร', 'cashdocs'], ['รับรถใช้เอกสารอะไร', 'pickup'], ['จดทะเบียนใช้เอกสารอะไร', 'regdocs'], ['ต่างชาติซื้อรถใช้เอกสารอะไร', 'foreigndocs'], ['ออกในนามบริษัทใช้เอกสารอะไร', 'corpdocs']]) expect(parseOpsSpec(normalizeQuery(q)), q).toEqual({ kind: 'howto', what })
  expect(normalizeQuery('วิภาใช้เอกสารอะไร')).toBe('วิภาขาดเอกสารอะไร')
})

it('คำถามทั่วไปไม่ถูกเข้าใจผิดเป็นชื่อลูกค้า', () => {
  expect(salesAlias('เอกสารนี้ใช้ทำอะไรได้บ้าง')).toBe('บันทึกแล้วทำอะไรต่อ')
  for (const q of ['บันทึกแล้วทำอะไรต่อ', 'บันทึกในแฟ้ม']) expect(salesAlias(q), q).toBe(q)
  expect(custAsk(normalizeQuery('คิดวงเงินจากสลิปวิภา'))).toEqual({ who: 'วิภา', topic: 'loan' })
  expect(custAsk(normalizeQuery('วิภามีรถเทิร์นไหม'))).toEqual({ who: 'วิภา', topic: 'old' })
  expect(custAsk(normalizeQuery('วิภายังไม่จองเพราะอะไร'))).toEqual({ who: 'วิภา', topic: 'why' })
})
