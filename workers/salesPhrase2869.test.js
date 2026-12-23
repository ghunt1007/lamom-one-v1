import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { parseBudgetAsk, budgetText } from '../src/utils/budgetPick.js'
import { custAsk, custAskLine } from '../src/utils/custAsk.js'
import { parsePrefCmd } from '../src/utils/namePhrase.js'
import { isKbQuestion, pickKb, lineKbAnswer } from './lineKb.js'

const cars = [{ brand: 'DEEPAL', model: 'S07 (2026)', price: 1099000, year: 2026 }, { brand: 'DEEPAL', model: 'S05 (2026)', price: 799000, year: 2026 }, { brand: 'BYD', model: 'Dolphin', price: 499000 }]
describe('2869 budget', () => {
  it('อ่านงบ/ค่างวด/ดาวน์/เงินเดือน', () => {
    expect(parseBudgetAsk('ผ่อน 15000 ได้รุ่นไหน')).toMatchObject({ monthly: 15000 })
    expect(parseBudgetAsk('มีเงินดาวน์ 1 แสน ซื้อรุ่นไหนได้')).toMatchObject({ down: 100000 })
    expect(parseBudgetAsk('เงินเดือน 25000 ซื้อรุ่นไหนได้')).toMatchObject({ income: 25000 })
    expect(parseBudgetAsk('งบ 8 แสน รุ่นไหนดี')).toMatchObject({ price: 800000 })
    expect(parseBudgetAsk('วิภาเงินเดือน 30000')).toBeNull()
    expect(parseBudgetAsk('รุ่นไหนขายดี')).toBeNull()
  })
  it('เฉพาะยี่ห้อร้าน + บอกทางออกเมื่อไม่ไหว', () => {
    const t = budgetText({ monthly: 10000 }, cars, { brands: ['deepal'] })
    expect(t).toContain('S05'); expect(t).not.toContain('Dolphin'); expect(t).not.toContain('S07')
    expect(budgetText({ monthly: 7000 }, cars, { brands: ['deepal'] })).toMatch(/ยังไม่มีรุ่นที่ลงตัว[\s\S]*💡 ดาวน์/)
  })
})
describe('2869 phrases', () => {
  const p = t => parseLineCommand(t)
  it('ใบจอง / คืนเงินจอง / ไม่พอใจ', () => {
    expect(p('เปิดใบจองวิภา')).toMatchObject({ type: 'withdrawlink', q: 'วิภา', open: true })
    expect(p('จองให้วิภา S07 สีขาว')).toMatchObject({ q: 'วิภา', open: true })
    expect(p('วิภาขอคืนเงินจอง')).toMatchObject({ type: 'withdrawlink', q: 'วิภา' })
    expect(p('วิภาไม่พอใจ').type).toBe('none')
    expect(p('ลูกค้าไม่พอใจมีใครบ้าง').type).not.toBe('none')
  })
  it('ใบเสนอ ค่างวด งาน ลีด', () => {
    expect(p('แก้ใบเสนอราคาวิภาดาวน์ 25%')).toEqual(p('ออกใบเสนอ วิภา ดาวน์ 25%'))
    expect(p('วันนี้ฉันต้องทำอะไรบ้าง')).toEqual(p('งาน'))
    expect(p('วิภาขอดาวน์ 25%')).toEqual(p('ผ่อน วิภา ดาวน์ 25%'))
    expect(p('สมหมาย 0891112223 สนใจ S05').type).toBe(p('ลีดใหม่ สมหมาย 0891112223 S05').type)
    expect(p('ลูกค้าอยากได้ SUV 7 ที่นั่ง')).toMatchObject({ type: 'budget' })
  })
  it('สีตัดคำต่อท้าย', () => { expect(parsePrefCmd('วิภาอยากได้สีแดงแต่ไม่มี')).toEqual({ q: 'วิภา', color: 'แดง' }) })
  it('ขั้นต่อไปของลูกค้า', () => {
    const a = custAsk('วิภาต้องทำอะไรต่อ'); expect(a).toMatchObject({ topic: 'next' })
    expect(custAskLine('next', { c: {}, b: { status: 'รอส่งมอบ' }, quotes: [], policies: [], today: '2026-12-23' })).toMatch(/^👉/)
  })
})
describe('2869 kb', () => {
  const kb = [{ title: 'การรับประกันแบตเตอรี่', content: 'แบตเตอรี่รับประกัน 8 ปี หรือ 180,000 กม.' }, { title: 'เก่า', content: 'แบตเตอรี่รับประกัน 5 ปี', validTo: '2026-01-01' }, { title: 'โปรของแถม', content: 'ฟิล์ม พรม' }]
  const ai = (text, seen = {}) => async (u, i) => { seen.body = i.body; return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) } }
  it('เลือกบทความที่ตรง ไม่เอาที่หมดอายุ', () => { expect(pickKb(kb, 'แบตรับประกันกี่ปี', { today: '2026-12-23' }).map(x => x.title)).toEqual(['การรับประกันแบตเตอรี่']) })
  it('ตอบพร้อมที่มา · ไม่มีในคลัง = เงียบ · ไม่ส่งเบอร์/ชื่อลูกค้า', async () => {
    const seen = {}
    expect(await lineKbAnswer({ GEMINI_API_KEY: 'k' }, 'วิภา 0812345678 ถามว่าแบตรับประกันกี่ปี', kb, '2026-12-23', ai('8 ปี', seen))).toMatch(/8 ปี[\s\S]*📚/)
    expect(seen.body).not.toMatch(/0812345678|วิภา/)
    expect(await lineKbAnswer({ GEMINI_API_KEY: 'k' }, 'แบตรับประกันกี่ปี', kb, '2026-12-23', ai('ไม่พบในความรู้'))).toBe('')
    expect(isKbQuestion('วิภาจองแล้ว')).toBe(false)
  })
})
