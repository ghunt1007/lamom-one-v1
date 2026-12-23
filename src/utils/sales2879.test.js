// (v1.0.2879) รายได้เท่านี้ออกรุ่นนี้ไหวไหม · ใบเสนอวันนี้ · อยากได้ของที่ไม่ใช่รุ่นรถ
import { describe, it, expect } from 'vitest'
import { parseBudgetAsk, budgetText } from './budgetPick.js'
import { parseQuoteSpec, quoteOutcomeText } from './quoteQuestions.js'
import { salesPhraseRewrite as R } from './salesPhrase.js'
import { parseLamiCommand } from './lamiCommands.js'
import { parseInterest } from '../../workers/interestCmd.js'
import { parseThaiDue } from '../../workers/daily-report.js'

const V = [{ brand: 'DEEPAL', model: 'S07', price: 1099000, year: 2026 }, { brand: 'DEEPAL', model: 'S05', price: 799000, year: 2026 }]
describe('เงินเดือนกับรุ่นที่ถาม', () => {
  it('อ่านรายได้ + รุ่น', () => {
    expect(parseBudgetAsk('เงินเดือน 25000 ออก S07 ได้ไหม')).toMatchObject({ income: 25000, model: 'S07' })
    expect(parseBudgetAsk('รายได้ 6 หมื่น ผ่อน S05 ไหวไหม')).toMatchObject({ income: 60000, model: 'S05' })
    expect(parseBudgetAsk('เงินเดือน 25000 ซื้อรุ่นไหนได้').model).toBeUndefined()
  })
  it('บอกดาวน์ขั้นต่ำที่ค่างวดไม่เกินเกณฑ์', () => {
    const t = budgetText(parseBudgetAsk('เงินเดือน 25000 ออก S07 ได้ไหม'), V)
    expect(t).toMatch(/DEEPAL S07/i); expect(t).toMatch(/ต้องดาวน์อย่างน้อย \d+%/); expect(t).toMatch(/รายได้ควรถึง/)
    expect(budgetText({ income: 8000, model: 'S07' }, V)).toMatch(/ผู้กู้ร่วม/)
    expect(budgetText({ income: 90000, model: 'S05' }, V)).not.toMatch(/รายได้ไม่ถึง/)
    expect(budgetText({ income: 25000, model: 'ZZ9' }, V)).toMatch(/ไม่พบรุ่น/)
  })
})
it('ใบเสนอวันนี้ = นับเฉพาะวันนี้ พร้อมชื่อ', () => {
  expect(parseQuoteSpec('ใบเสนอวันนี้ออกไปกี่ใบ')).toMatchObject({ focus: 'outcome', day: true })
  const q = [{ createdDate: '2026-12-23', customerName: 'เอก', vehicleLabel: 'S07', status: 'sent' }, { createdDate: '2026-12-01', customerName: 'บี', status: 'sent' }]
  expect(quoteOutcomeText(q, '2026-12-23', { day: true })).toMatch(/ออก 1 ใบ\n• เอก · S07$/)
  expect(quoteOutcomeText([], '2026-12-23', { day: true })).toBe('📄 วันนี้ยังไม่มีใบเสนอราคาออก')
})
it('อยากได้ของที่ไม่ใช่รุ่น ไม่เปลี่ยนรุ่นที่สนใจ', () => {
  const c = [{ id: 'a', firstName: 'วิภา', interestedModel: 'S07' }]
  for (const s of ['วิภาอยากได้ส่วนต่าง 300000', 'วิภาอยากได้ของแถม']) { expect(parseInterest(s)).toBeNull(); expect(parseLamiCommand(s, c, '2026-12-23').some(x => x.kind === 'model')).toBe(false) }
  expect(parseLamiCommand('วิภาสนใจ S05', c, '2026-12-23')[0]).toMatchObject({ kind: 'model', model: 'S05' })
})
it('เขียนใหม่ + เดือนหน้า', () => {
  expect(R('ยื่นไฟแนนซ์ให้วิภาแล้ว')).toBe('วิภาส่งไฟแนนซ์แล้ว')
  expect(R('ใครดูแลวิภา')).toBe('วิภาถึงไหนแล้ว')
  expect(R('แม่ค้าออกรถได้ไหม')).toBe('ค้าขายใช้เอกสารอะไรบ้าง')
  expect(R('ใครยังไม่ได้ใบเสนอ')).toBe('ลูกค้าคนไหนยังไม่มีใบเสนอราคา')
  expect(parseThaiDue('เดือนหน้า', '2026-12-23')).toBe('2027-01-22')
  expect(parseThaiDue('ต้นเดือนหน้า', '2026-12-23')).toBe('2027-01-01')
})
