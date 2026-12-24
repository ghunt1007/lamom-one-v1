import { it, expect } from 'vitest'
import { templateDraft, isDraftAsk } from './draftTemplates.js'
import { docWorkAsk, docWorkAnswer } from './docWork.js'
import { docsFor } from './finDocList.js'
import { salesAlias } from './salesPhrase.js'

it('ข้อกังวลมีคำตอบพร้อมส่ง และไม่ใส่ตัวเลขรับประกัน/ระยะวิ่งเอง', () => {
  for (const q of ['ลูกค้ากลัวแบตเสื่อมตอบยังไง', 'ลูกค้ากลัวขายต่อราคาตก', 'ลูกค้าถามว่าแบตรับประกันกี่ปี', 'ลูกค้ากลัวไฟไหม้', 'ลูกค้าถามว่าวิ่งได้กี่กิโล', 'ลูกค้าบอกเบี้ยประกันแพง', 'ลูกค้ากลัวศูนย์บริการน้อย', 'ลูกค้าบอกดอกเบี้ยแพง', 'ลูกค้าบอกดาวน์ไม่พอ', 'ลูกค้าไม่อยากโอนจองก่อน', 'ลูกค้าอยากเปลี่ยนสี', 'ลูกค้ากลัวน้ำท่วม']) {
    const t = templateDraft(q, { model: 'S07' }); expect(t, q).toBeTruthy(); expect(t.replace(/S07/g, '')).not.toMatch(/\d/); expect(isDraftAsk(q), q).toBe(true)
  }
  expect(templateDraft('ช่วยคิดแคปชั่นแบตประกัน')).toBe('')
  expect(isDraftAsk('ลูกค้าบอกว่าใครขาย')).toBe(false)
})
it('พร้อมยื่น / สลิปไม่มีใบจอง', () => {
  expect(docWorkAsk('ใครพร้อมยื่นไฟแนนซ์')).toEqual({ kind: 'docwork', m: 'ready' }); expect(docWorkAsk('ใครส่งสลิปแล้วยังไม่มีใบจอง')).toEqual({ kind: 'docwork', m: 'slip' })
  const occupation = 'พนักงานบริษัทเอกชน', at = '2026-12-20T01:00:00Z'
  const d = { customers: [{ id: 'a', firstName: 'ก้อง', occupation }, { id: 'b', firstName: 'บี' }], docs: [{ status: 'saved', category: 'customer_doc', createdAt: at, savedTo: { customerId: 'a', docTypes: docsFor(occupation) } }, { status: 'saved', category: 'payment_slip', createdAt: at, savedTo: { customerId: 'b', waitBk: { slip: { amount: 5000 } } } }] }
  expect(docWorkAnswer(d, { m: 'ready', today: '2026-12-24' }).text).toContain('ยื่นไฟแนนซ์ให้ ก้อง')
  expect(docWorkAnswer(d, { m: 'slip', today: '2026-12-24' }).text).toContain('฿5,000')
  expect(docWorkAnswer({}, { m: 'ready', today: '2026-12-24' }).n).toBe(0)
  expect(salesAlias('ใช้เอกสารวิภาทำใบจอง')).toBe('ทำใบจองให้ วิภา'); expect(salesAlias('เอาเอกสารวิภาไปยื่นไฟแนนซ์')).toBe('ยื่นไฟแนนซ์ให้ วิภา')
})
