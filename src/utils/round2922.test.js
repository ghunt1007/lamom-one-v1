import { describe, it, expect } from 'vitest'
import { vinK, vinCheck, vinOdd, vinNear } from './vin.js'
import { bookingListCheck } from './bookingListDoc.js'
import { deliveryExtra, deliveryDocConfirm } from './deliveryDoc.js'
import { deliveryFormCheck, planVinFills } from './docReader.js'

import { parsePaySpec, payAnswer, payCustomerText, isRateQuestion } from './payQuestions.js'
import { parseBindCmd } from '../../workers/lineDoc.js'
import { normalizeQuery } from './queryNormalize.js'
const D = '0123456789X'
const make = (head, tail) => [...D].map(x => head + x + tail).find(vinCheck) // เลขที่ผ่านสูตรจริง
const own = [1, 2, 3, 4, 5, 6].map(n => make('LS6A2E16', `SA00000${n}`))
const good = make('LS6A2E16', 'SA000099'), bad = good.slice(0, 16) + (good[16] === '8' ? '3' : '8')
const bks = own.map((vin, i) => ({ id: 'b' + i, bookingNo: 'B' + i, custName: 'ลูกค้า ' + i, vin, status: 'รอส่งมอบ' }))
const t = { id: 'x', bookingNo: 'BX', custName: 'มานะ ใจดี', vin: '', status: 'รอส่งมอบ' }

describe('เลขตัวถัง', () => {
  it('ตัวอย่างมาตรฐานผ่านสูตร · I/O/Q → 1/0', () => {
    expect(vinCheck('1M8GDM9AXKP042788')).toBe(true); expect(vinCheck('1M8GDM9AXKP042789')).toBe(false)
    expect(vinK('LS6A2EI6OSAO00001')).toBe('LS6A2E160SA000001'); expect(vinK('ls6-io')).toBe('LS6IO') // ไม่ครบ 17 ไม่แก้
  })
  it('เตือนเฉพาะเมื่อรถโรงงานเดียวกันในร้านผ่านสูตร', () => {
    expect(vinOdd(good, own)).toBe(false); expect(vinOdd(bad, own)).toBe(true)
    expect(vinOdd(bad, own.slice(0, 4))).toBe(false); expect(vinOdd(bad, own.map(v => v.slice(0, 16) + (v[16] === '8' ? '3' : '8')))).toBe(false)
    expect(vinNear(good, bad)).toBe(true); expect(vinNear(good, own[0])).toBe(false)
  })
  it('รายการจอง: เลขเพี้ยนไม่เติมเอง บอกให้เทียบ', () => {
    const row = v => ({ custName: 'มานะ ใจดี', bookingNo: 'BX', phone: '', vin: v, model: '', color: '', date: '', delivery: '', status: '', price: 0, sales: '' })
    expect(bookingListCheck([row(good)], [...bks, t]).rows[0].fill.vin).toBe(good)
    const r = bookingListCheck([row(bad)], [...bks, t]).rows[0]
    expect(r.fill.vin).toBeUndefined(); expect(r.diffs.join()).toContain('อ่านเพี้ยน')
    expect(bookingListCheck([row(bad)], [...bks, { ...t, vin: good }]).rows[0].diffs.join()).toContain('ต่างตัวเดียว')
  })
  it('ใบส่งมอบ / ตารางส่งมอบ', () => {
    const pre = v => ({ id: 'x', date: '2026-12-24', vin: v })
    expect(deliveryExtra(pre(good), t, null, own).vin).toBe(good)
    const ex = deliveryExtra(pre(bad), t, null, own)
    expect(ex.vin).toBeUndefined(); expect(deliveryDocConfirm(t, ex, pre(bad)).join()).toContain('อ่านเพี้ยน')
    expect(deliveryFormCheck({ bookingNo: 'BX', vin: bad }, null, [{ ...t, vin: good }]).diffs[0].label).toContain('ต่างตัวเดียว')
    const dp = v => ({ rows: [{ b: t, row: { vin: v }, state: 'same' }] })
    expect(planVinFills(dp(good), [...bks, t])).toHaveLength(1); expect(planVinFills(dp(bad), [...bks, t])).toHaveLength(0)
  })
})

describe('เทียบดาวน์ / ประโยคใหม่', () => {
  const V = [{ brand: 'Deepal', model: 'S05', variant: 'BEV LITE', price: 800000 }]
  it('สองดาวน์ = เทียบให้ · ตัวเลขอื่นไม่ถูกตีเป็นดาวน์', () => {
    for (const q of ['ผ่อน s05 ดาวน์ 15% กับ 25%', 's05 ดาวน์ 15 25 ต่างกันเท่าไหร่', 'เทียบดาวน์ 15 กับ 25 s05', 's05 ดาวน์ 25% หรือ 15%']) expect(parsePaySpec(q, V)?.downs, q).toEqual([15, 25])
    expect(parsePaySpec('ผ่อน s05 ดาวน์ 10, 20 และ 30% 60 งวด', V)).toMatchObject({ downs: [10, 20, 30], months: 60 })
    for (const q of ['ผ่อน s05 ดาวน์ 15% 60 งวด', 'ผ่อน s05 ดาวน์ 15 60 งวด', 's05 ดาวน์ 15 ผ่อนเท่าไหร่']) { const r = parsePaySpec(q, V); expect(r.downs, q).toBeUndefined(); expect(r.downPct, q).toBe(15) }
    expect(parsePaySpec('ผ่อน s05 ดาวน์ 15 หมื่น', V).downPct).toBeCloseTo(18.75, 2)
    expect(parsePaySpec('ผ่อน s05 ดาวน์ 2 แสน 72 งวด', V).downPct).toBe(25)
    const t = payAnswer(parsePaySpec('ผ่อน s05 ดาวน์ 15% กับ 25% 60 งวด', V))
    expect(t).toContain('⚖️ ดาวน์ 25% จ่ายก้อนแรกเพิ่ม ฿80,000'); expect(t).not.toMatch(/undefined|NaN/)
    expect(payCustomerText(parsePaySpec('ผ่อน s05 ดาวน์ 15% กับ 25%', V))).toContain('ดาวน์ 25%')
  })
  it('เล่าเรื่องลูกค้า ไม่ใช่ถามเรท · ผูกเอกสารไม่กินคำถาม', () => {
    expect(isRateQuestion('มานะบอกว่าไฟแนนซ์ดอกแพง')).toBe(false); expect(isRateQuestion('บอกดอกเบี้ยหน่อย')).toBe(true); expect(isRateQuestion('ดอกเบี้ยเท่าไหร่')).toBe(true)
    expect(parseBindCmd('เอกสารของมานะครบหรือยัง')).toBe(null); expect(parseBindCmd('เอกสารของมานะ')).toEqual({ q: 'มานะ' })
    const n = { 'มานะเปลี่ยนใจเอา s07': 'มานะเปลี่ยนรุ่นเป็น S07', 'มานะเปลี่ยนใจไปซื้อ BYD': 'เสียดีล มานะ ซื้อ BYD', 'ฝากโน้ตมานะ ชอบสีเทา': 'จด มานะ ชอบสีเทา', 'พรุ่งนี้ใครส่งรถ': 'ส่งมอบพรุ่งนี้', 'มานะเลื่อนมาดูรถเป็นเสาร์นี้': 'เลื่อนนัดมานะ เสาร์นี้' }
    for (const [a, b] of Object.entries(n)) expect(normalizeQuery(a), a).toBe(b)
    for (const q of ['ลูกค้าใกล้ซื้อหรือยัง']) expect(normalizeQuery(q), q).not.toMatch(/^หา/)
  })
  it('คำพูดเซลส์ → คำสั่งเดิม', () => {
    const n = { 'เทียบดาวน์ 15 กับ 25 ของมานะ': 'มานะผ่อน ดาวน์ 15% กับ 25%', 'มานะขอใบเสนออีกแบบดาวน์ 30%': 'ออกใบเสนอ มานะ ดาวน์ 30%', 'เปลี่ยนมานะเป็นซื้อสด': 'ออกใบเสนอ มานะ เงินสด', 'เลขถังรถสมชาย': 'เลขถังของ สมชาย', 'ปีใหม่ร้านหยุดวันไหน': 'วันหยุดร้าน', 'มานะไปออกค่ายอื่นแล้ว': 'มานะซื้อที่อื่นแล้ว' }
    for (const [a, b] of Object.entries(n)) expect(normalizeQuery(a), a).toBe(b)
    expect(normalizeQuery('ใครไปซื้อยี่ห้ออื่นแล้ว')).toBe('ลูกค้าไปซื้อที่อื่นกี่คน') // (v1.0.2974)
    for (const q of ['ลูกค้าไปซื้อยี่ห้ออื่นเยอะไหม', 'เลขถังรถทั้งหมด']) expect(normalizeQuery(q), q).toBe(q)
  })
})
