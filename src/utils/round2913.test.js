// (v1.0.2913) ถามเรื่องตัวลูกค้า · นัดพร้อมเรื่อง · เล่าเรื่องแล้วบอกขั้นต่อไป · ชื่อที่ลงท้าย "นะ"
import { describe, it, expect } from 'vitest'
import { custAsk, custAskLine } from './custAsk.js'
import { nameJoinFix, salesPhraseRewrite } from './salesPhrase.js'
import { storyTip } from './storyTips.js'
import { normalizeQuery } from './queryNormalize.js'
import { parseTradeInCmd } from './namePhrase.js'
import { parseLineCommand, parseApptArrive } from '../../workers/daily-report.js'

describe('v1.0.2913 ถามเรื่องตัวลูกค้า', () => {
  it.each([['มานะงบเท่าไหร่', 'budget'], ['มานะอยากได้สีอะไร', 'want'], ['มานะสนใจรุ่นไหน', 'want'], ['มานะทำงานอะไร', 'job'], ['รายได้มานะเท่าไหร่', 'job'], ['มานะอายุเท่าไหร่', 'birthday'], ['อีเมลมานะ', 'email'], ['มานะเทิร์นรถอะไร', 'old'], ['มานะเคยเสนอราคาไปเท่าไหร่', 'quote'], ['มานะเหลืออะไรต้องทำ', 'next'], ['ขอดูสลิปมานะ', 'docs'], ['ใบอนุมัติมานะได้ยอดเท่าไหร่', 'fin']])('%s', (q, topic) => {
    expect(custAsk(q)).toEqual({ who: 'มานะ', topic })
  })
  it('คำตอบ', () => {
    const c = { budget: 800000, interestedModel: 'S05', interestedColor: 'ขาว', occupation: 'ข้าราชการ', monthlyIncome: 30000, birthDate: '1990-12-25', email: 'a@b.c' }
    const L = t => custAskLine(t, { c, today: '2026-12-24' })
    expect(L('budget')).toContain('800,000')
    expect(L('want')).toBe('🚗 สนใจ S05 · สีขาว')
    expect(L('job')).toContain('ข้าราชการ · รายได้')
    expect(L('birthday')).toContain('อายุ 35 ปี')
    expect(custAskLine('birthday', { c, today: '2026-12-25' })).toContain('อายุ 36 ปี')
    expect(custAskLine('budget', { c: {} })).toContain('ยังไม่มีงบ')
  })
  it('คำถามไม่กลายเป็นคำสั่งบันทึก', () => {
    expect(parseTradeInCmd('มานะเทิร์นรถอะไร')).toBeNull()
    expect(parseApptArrive('มานะส่งสลิปมาแล้ว')).toBeNull()
    expect(salesPhraseRewrite('มานะส่งสลิปมาแล้ว')).toBe('มานะโอนแล้ว')
  })
})
describe('v1.0.2913 ชื่อ + นัด', () => {
  it('ชื่อที่ลงท้าย "นะ" ไม่ถูกตัด · คำสุภาพยังตัด', () => {
    expect(normalizeQuery('ขอดูสลิปมานะ')).toBe('ขอดูสลิปมานะ')
    expect(parseLineCommand('สถานะ').type).toBe('sboard')
    expect(parseLineCommand('ขอเบอร์สมชายนะ')).toMatchObject({ type: 'find', q: 'สมชาย' })
    expect(parseLineCommand('ขอเบอร์มานะ')).toMatchObject({ type: 'find', q: 'มานะ' })
  })
  it('นัดพร้อมบอกเรื่อง', () => {
    expect(parseLineCommand('นัดวิภาพรุ่งนี้ 10 โมง ดูรถ')).toMatchObject({ type: 'tdbook', q: 'วิภา', when: 'พรุ่งนี้', time: '10:00', kind: 'show' })
    expect(parseLineCommand('นัดมานะเสาร์นี้บ่ายสอง ทดลองขับ')).toMatchObject({ type: 'tdbook', q: 'มานะ', when: 'เสาร์นี้', time: '14:00' })
    expect(parseLineCommand('นัดมานะพรุ่งนี้ 10 โมง')).toMatchObject({ type: 'plan', q: 'มานะ' })
    expect(nameJoinFix('นัดมานะพรุ่งนี้ คุยเรื่องไฟแนนซ์', { line: true })).toBe('มานะ นัดคุยเรื่องไฟแนนซ์ พรุ่งนี้')
    expect(nameJoinFix('นัดมานะพรุ่งนี้ 10 โมง ดูรถ')).toBe('นัดมานะพรุ่งนี้ 10 โมง ดูรถ') // LAMI มีการ์ดของตัวเอง
    expect(parseLineCommand('มานะอยากมาดูรถเสาร์นี้')).toMatchObject({ type: 'tdbook', q: 'มานะ' })
    expect(parseLineCommand('เพื่อนมานะสนใจ S05 ชื่อสมศรี 0812345678')).toMatchObject({ type: 'addlead' })
  })
  it('ขั้นต่อไปจากเรื่องที่เล่า พิมพ์ตามแล้วใช้ได้จริง', () => {
    const o = { first: 'มานะ', model: 'DEEPAL S05' }
    expect(parseLineCommand(storyTip('ผ่อนไม่ไหว', o).split(': ')[1]).type).toBe('pay')
    expect(parseLineCommand(storyTip('ดาวน์ได้แสนเดียว', o).split(': ')[1]).type).toBe('pay')
    expect(storyTip('ดาวน์ได้ 2 แสน', o)).toContain('200000')
    expect(parseLineCommand(storyTip('จะซื้อสด', o).split(': ')[1])).toMatchObject({ type: 'quotecreate', cash: true })
    expect(parseLineCommand(storyTip('ขอดูรถจริง', o).split(': ')[1])).toMatchObject({ type: 'tdbook', q: 'มานะ' })
    expect(storyTip('ชอบมาก', o)).toBe('')
  })
})
describe('v1.0.2913 LAMI นัดมาดูรถ → หน้านัดหมายโชว์รูม', () => {
  const cs = [{ id: 'A', firstName: 'มานะ', lastName: 'ใจดี', phone: '0811111111', assignedTo: 'บี', interestedModel: 'S05' }]
  it('การ์ด + บันทึก · นัดเดิมวันเดียวกัน = แก้เวลา', async () => {
    const { parseLamiCommand, runLamiCommand } = await import('./lamiCommands.js')
    const [cmd] = parseLamiCommand('นัดมานะพรุ่งนี้ 10 โมง ดูรถ', cs, '2026-12-24')
    expect(cmd).toMatchObject({ kind: 'fu', dueDate: '2026-12-25', time: '10:00', show: 'ดูรถ / สอบถาม' })
    expect(parseLamiCommand('นัดโทรมานะพรุ่งนี้ 10 โมง', cs, '2026-12-24')[0].show).toBeUndefined()
    const w = [], db = rows => ({ listDocs: async () => rows, createDoc: async (c, d) => w.push(['c', c, d]), updateDocData: async (c, id, d) => w.push(['u', c, id, d]) })
    expect(await runLamiCommand(cmd, { me: 'บี', db: db([]) })).toContain('🏬 นัดเข้าโชว์รูม มานะ ใจดี วันที่ 25/12/2569')
    expect(w[0]).toMatchObject(['c', 'appointments', { customerId: 'A', date: '2026-12-25', time: '10:00', salesperson: 'บี', status: 'scheduled' }])
    w.length = 0
    const m = await runLamiCommand(cmd, { me: 'บี', db: db([{ id: 'X', customerId: 'A', date: '2026-12-25', time: '14:00', status: 'scheduled' }, { id: 'Y', customerId: 'B', custName: 'สมชาย', date: '2026-12-25', time: '10:00', status: 'scheduled', salesperson: 'บี' }]) })
    expect(m).toContain('แก้เวลานัด'); expect(m).toContain('สมชาย')
    expect(w).toEqual([['u', 'appointments', 'X', { time: '10:00', purpose: 'ดูรถ / สอบถาม' }]])
  })
})
