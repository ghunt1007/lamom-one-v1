import { describe, it, expect } from 'vitest'
import { custAsk, custAskLine, actualPayLine, drivesOf } from './custAsk.js'
import { parsePaySpec, payAnswer } from './payQuestions.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.2880 ถามเรื่องลูกค้าคนเดียว', () => {
  it('ทดลองขับเมื่อไหร่ = ของลูกค้าคนนี้', () => {
    for (const s of ['วิภาทดลองขับเมื่อไหร่', 'วิภาทดลองขับหรือยัง', 'วิภาลองขับรุ่นไหน']) {
      expect(custAsk(s)).toMatchObject({ who: 'วิภา', topic: 'td' })
      expect(parseLineCommand(s)).toMatchObject({ type: 'find', q: 'วิภา', ask: 'td' })
      expect(parseOpsSpec(s)).toBeNull()
    }
  })
  it('คำถามคิวรวมยังเป็นคิวรวม', () => {
    for (const s of ['ทดลองขับวันนี้', 'ใครทดลองขับวันนี้', 'พรุ่งนี้มีทดลองขับกี่คน', 'ลูกค้าคนไหนยังไม่ได้ทดลองขับ', 'ลูกค้าทดลองขับหรือยัง', 'วันนี้ทดลองขับกี่คน', 'S07 ทดลองขับเมื่อไหร่']) expect(custAsk(s)?.topic, s).not.toBe('td')
  })
  it('บรรทัดคำตอบ', () => {
    const c = { id: 'a', firstName: 'วิภา', lastName: 'ก', phone: '0811111111' }
    const rows = [{ customerId: 'a', model: 'S07', date: '2026-12-20', time: '10:00', status: 'done', result: 'hot' }, { customerId: 'b', customerName: 'วิภา ก', date: '2026-12-21' }, { phone: '081-111-1111', model: 'S05', date: '2026-12-01', status: 'cancelled' }]
    const d = drivesOf(rows, c)
    expect(d).toHaveLength(2)
    expect(custAskLine('td', { c, drives: d }).split('\n')[0]).toContain('ขับแล้ว S07')
    expect(custAskLine('td', { c, drives: [] })).toContain('ยังไม่เคยทดลองขับ')
  })
  it('โทรล่าสุดเมื่อไหร่ ไม่ใช่คำสั่งโทร', () => {
    expect(parseLineCommand('โทรหาวิภาล่าสุดเมื่อไหร่')).toMatchObject({ type: 'find', q: 'วิภา', ask: 'last' })
    expect(parseLineCommand('โทรหาวิภา').ask).toBeUndefined()
  })
  it('ค่างวดจริงในใบจอง', () => {
    expect(actualPayLine({ status: 'จอง', price: 1e6, down: 2e5, financeAmount: 8e5, monthly: 15000, installments: 60 })).toContain('15,000')
    expect(actualPayLine({ status: 'ถอนจอง', monthly: 15000 })).toBe('')
    expect(actualPayLine(null)).toBe('')
  })
})
describe('v1.0.2880 ยอดจัด', () => {
  it('ไม่หักดาวน์ซ้ำ', () => {
    for (const s of ['ยอดจัด 800000 60 งวด ผ่อนเท่าไหร่', 'ยอดจัด 8 แสน 60 งวด']) {
      const p = parsePaySpec(s)
      expect(p, s).toMatchObject({ price: 800000, downPct: 0, months: 60, loanOnly: true })
      expect(payAnswer(p)).toContain('ยอดจัด ฿800,000'); expect(payAnswer(p)).not.toContain('ดาวน์')
    }
  })
  it('ราคารถปกติเหมือนเดิม', () => {
    const p = parsePaySpec('ผ่อนรถราคา 800000 ดาวน์ 20% 60 งวด')
    expect(p).toMatchObject({ price: 800000, downPct: 20 }); expect(p.loanOnly).toBeUndefined()
  })
})
describe('v1.0.2880 LINE ร่างคำตอบ', () => {
  it('ลูกค้าถามว่า…', () => {
    expect(parseLineCommand('ลูกค้าถามว่าชาร์จเต็มกี่บาท').type).toBe('draft')
    expect(parseLineCommand('ข้อความอวยพรปีใหม่ลูกค้า')).toMatchObject({ type: 'ops', kind: 'greeting' }) // (v1.0.2939) มีข้อความพร้อมส่ง ไม่ต้องรอ AI
    expect(parseLineCommand('ลูกค้าคนไหนควรโทร').type).not.toBe('draft')
  })
})
