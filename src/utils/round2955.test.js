import { describe, it, expect } from 'vitest'
import { flatMonthly, ratesFromPays } from './installment.js'
import { parseDocReply, catFromWords } from './docReader.js'
import { normalizeProgram } from './salesPrograms.js'

const cell = (price, down, months, rate) => ({ down, months, rate: null, price, monthly: flatMonthly(price, down, months, rate).monthly })
describe('v1.0.2955 ตารางค่างวดสำเร็จรูป → ดอกเบี้ย', () => {
  it('คิดดอกเบี้ยย้อนทุกช่อง รวมช่องเดียวกันจากหลายราคา', () => {
    const rates = [899000, 1099000].flatMap(p => [[25, 48, 1.99], [25, 84, 2.79]].map(([d, m, r]) => cell(p, d, m, r)))
    const r = parseDocReply(JSON.stringify({ category: 'finance_rate', title: 'ตารางผ่อน', summary: 's', keyPoints: ['k'], programs: [{ title: 'ตารางผ่อน S05', financeCo: 'กรุงศรี', models: 'S05', rates }] }))
    const p = normalizeProgram(r.programs[0])
    expect(p.rates).toHaveLength(2)
    expect(p.rates[0].rate).toBeCloseTo(1.99, 1)
    expect(p.rates[1]).toMatchObject({ down: 25, months: 84 })
    expect(p.rates[1].rate).toBeCloseTo(2.79, 1)
    expect(r.programs[0].note).toContain('คิดย้อน')
  })
  it('ดาวน์เป็นบาท · ดอกเบี้ยเขียนไว้แล้ว/0% ไม่แตะ · ค่างวดผิดปกติไม่เดา', () => {
    expect(ratesFromPays({ price: 1000000, rates: [{ down: '250,000', months: 60, monthly: flatMonthly(1000000, 25, 60, 2.5).monthly }] }).rates[0]).toMatchObject({ down: 25, months: 60, rate: 2.5 })
    expect(ratesFromPays({ rates: [{ down: 25, months: 48, rate: 1.99, monthly: 9000 }] })).toEqual({})
    expect(ratesFromPays({ rates: [{ down: 25, months: 48, rate: 0, monthly: 9000 }] })).toEqual({})
    expect(ratesFromPays({ rates: [{ ...cell(900000, 25, 60, 2.5), rate: 0 }] }).rates[0].rate).toBeCloseTo(2.5, 1)
    expect(ratesFromPays({ rates: [{ ...cell(900000, 25, 60, 0), rate: 0 }] }).rates[0].rate).toBe(0)
    expect(ratesFromPays({ rates: [{ down: 25, months: 48, monthly: 9000 }] })).toMatchObject({ rates: [], note: 'อ่านดอกเบี้ยไม่ได้ 1 ช่อง' })
  })
  it('สองรุ่นดอกต่างกันจริง = ใช้ตัวสูงกว่าและบอกไว้', () => {
    const x = ratesFromPays({ rates: [cell(900000, 25, 60, 1.5), cell(1200000, 25, 60, 2.9)] })
    expect(x.rates).toHaveLength(1); expect(x.rates[0].rate).toBeCloseTo(2.9, 1); expect(x.note).toContain('บางรุ่น')
  })
  it('คำที่พิมพ์', () => { expect(catFromWords('ตารางผ่อน')).toBe('finance_rate') })
})

import { salesAlias } from './salesPhrase.js'
import { howtoAsk, howtoText } from './saleHowto.js'
import { factsIn, factsLabel } from './custFacts.js'
import { leadModelSpec, leadModelAnswer } from './opsQuestions.js'
import { faqUnanswered } from './shopFaq.js'
describe('v1.0.2955 ประโยคที่เซลส์พิมพ์จริง', () => {
  it('เขียนใหม่เป็นคำที่ระบบรู้จัก', () => {
    for (const [q, a] of [['มีใครขอสีขาวบ้าง', 'ลูกค้าที่อยากได้สีขาว'], ['ใครรอรถเทิร์นอยู่', 'ใครมีรถเทิร์น'], ['ใครสนใจโปร S07', 'ใครสนใจ S07'], ['สมชายสนใจโปร S07', 'สมชายสนใจ S07'],
      ['เมื่อวานใครมาโชว์รูมบ้าง', 'walk-in เมื่อวาน'], ['พรุ่งนี้ต้องทำอะไรบ้าง', 'งานพรุ่งนี้'], ['ฝากลูกค้าสมชายให้เอดูแล', 'โอนสมชายให้เอ'], ['คู่แข่ง BYD ตอนนี้มีโปรอะไร', 'โปร BYD'],
      ['เงินจองคืนได้ไหม', 'จองแล้วยกเลิกได้เงินคืนไหม'], ['จองเท่าไหร่', 'เงินจองขั้นต่ำเท่าไหร่'], ['จดทะเบียนใช้เวลากี่วัน', 'ป้ายขาวได้ภายในกี่วัน'], ['S05 พร้อมส่งกี่วันได้', 'จอง S05 วันนี้ได้รถเมื่อไหร่']]) expect([q, salesAlias(q)]).toEqual([q, a])
    for (const q of ['เงินจองขั้นต่ำเท่าไหร่', 'ลองขับที่บ้านได้ไหม', 'ส่งมอบรถถึงบ้านได้ไหม']) expect([q, !!faqUnanswered(q)]).toEqual([q, true])
  })
  it('ถามเรื่องรถไม่บอกรุ่น / ไม่มีสลิป', () => {
    for (const q of ['ค่าไฟชาร์จเต็มกี่บาท', 'ชาร์จบ้านกี่ชั่วโมงเต็ม', 'รับประกันแบตกี่ปี', 'รถวิ่งได้กี่กิโล']) expect([q, howtoAsk(salesAlias(q))]).toEqual([q, 'whichcar'])
    for (const q of ['แม่บ้านไม่มีสลิปจัดได้ไหม', 'แม่บ้านจัดไฟแนนซ์ใช้เอกสารอะไร', 'นักศึกษาออกรถได้ไหม']) expect([q, howtoAsk(q)]).toEqual([q, 'noslip'])
    expect(howtoText('noslip')).toContain('ผู้กู้ร่วม'); expect(howtoText('whichcar')).toContain('S07')
  })
  it('ขอไม่รับข่าวสาร → ลงแฟ้ม + ดูรายชื่อได้', () => {
    for (const q of ['ไม่รับข่าวสาร', 'ขอไม่รับโปรโมชั่น', 'ไม่ต้องส่งโปร', 'เลิกรับข่าว']) expect([q, factsIn(q).marketingConsent]).toEqual([q, 'no'])
    expect(factsIn('รับข่าวสารได้').marketingConsent).toBe('yes')
    for (const q of ['ไม่รับโปรดอกต่ำ', 'ไม่รับสาย', 'ชอบโปรนี้']) expect([q, factsIn(q).marketingConsent]).toEqual([q, undefined])
    expect(factsLabel({ marketingConsent: 'no' })).toContain('ไม่รับ')
    expect(leadModelSpec('ใครไม่รับข่าวสารบ้าง')).toMatchObject({ kind: 'leadmodel', optout: true })
    expect(leadModelAnswer([{ firstName: 'วิภา', marketingConsent: 'no' }, { firstName: 'มานะ' }], { optout: true })).toMatchObject({ n: 1 })
  })
})
