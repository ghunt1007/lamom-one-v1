import { describe, it, expect } from 'vitest'
import { maybePayQuestion, parsePaySpec, payAnswer, payFollowUps, payCustomerText } from './payQuestions.js'
import { parseLamiCommand } from './lamiCommands.js'
import { parseStockSpec } from './stockQuestions.js'
import { isMonthQuestion } from './monthBrief.js'

const vs = [
  { brand: 'DEEPAL', model: 'S07', variant: 'Max', price: 1399000 },
  { brand: 'DEEPAL', model: 'S07', variant: 'Pro', price: 1299000 },
  { brand: 'AION', model: 'AION V', variant: '', price: 899000 },
]

describe('parsePaySpec', () => {
  it('reads model, down, months, rate', () => {
    expect(parsePaySpec('S07 ดาวน์ 20% ผ่อน 60 งวดเท่าไหร่', vs)).toEqual({ price: 1299000, car: 'DEEPAL S07 Pro (รุ่นเริ่มต้น)', months: 60, rate: null, downPct: 20 })
    expect(parsePaySpec('ผ่อน s07 max 5 ปี ดอก 2.5', vs)).toMatchObject({ price: 1399000, car: 'DEEPAL S07 Max', months: 60, rate: 2.5, downPct: null })
    expect(parsePaySpec('ผ่อน AION V เดือนละเท่าไหร่?', vs)).toMatchObject({ price: 899000, car: 'AION V', months: null, downPct: null })
  })
  it('reads an explicit price and a down amount', () => {
    expect(parsePaySpec('ราคา 899,000 ดาวน์ 25% 72 งวด ผ่อนเท่าไหร่', [])).toMatchObject({ price: 899000, car: '', months: 72, downPct: expect.closeTo(25, 1) })
    expect(parsePaySpec('รถ 1.2 ล้าน ดาวน์ 2 แสน ผ่อน 84 งวด', [])).toMatchObject({ price: 1200000, months: 84, downPct: expect.closeTo(16.7, 1) })
    expect(parsePaySpec('ค่างวด 899000 ดาวน์ 100000 60 งวด', [])).toMatchObject({ price: 899000, downPct: expect.closeTo(11.1, 1) })
    expect(parsePaySpec('ผ่อน 0% aion v 48 งวด', vs)).toMatchObject({ rate: 0, months: 48 })
  })
  it('leaves commands and other questions alone', () => {
    for (const q of ['โทรหาสมชายแล้ว สนใจผ่อน 0%', 'ลูกค้าคนไหนสนใจผ่อน', 'ผ่อนเท่าไหร่', 'S07 สีขาวมีไหม', 'ผ่อน 899000 ดาวน์ 900000', 'ใครผ่อนไม่ผ่าน', '']) expect(parsePaySpec(q, vs), q).toBeNull()
    expect(maybePayQuestion('วันนี้มีอะไรบ้าง')).toBe(false)
    const yrs = [{ brand: 'Deepal', model: 'S07 (2024)', variant: 'Std', price: 1119000, year: 2024 }, { brand: 'Deepal', model: 'S07 (2026)', variant: 'New', price: 1199000, year: 2026 }]
    expect(parsePaySpec('ผ่อน S07 60 งวด', yrs)).toMatchObject({ price: 1199000, car: 'Deepal S07 (2026) New' })
    expect(parsePaySpec('ผ่อน S07 (2024) 60 งวด', yrs)).toMatchObject({ price: 1119000 })
    for (const q of ['S07 ดาวน์ 20% ผ่อน 60 งวดเท่าไหร่', 'ผ่อน AION V เดือนละเท่าไหร่']) {
      expect(parseStockSpec(q, vs)).toBeNull(); expect(isMonthQuestion(q)).toBe(false)
      expect(parseLamiCommand(q, [{ id: 'a', firstName: 'สมชาย', stage: 'lead' }], '2026-11-11')).toEqual([])
    }
  })
})

describe('payAnswer', () => {
  it('computes one plan', () => {
    const t = payAnswer(parsePaySpec('ราคา 899,000 ดาวน์ 25% 72 งวด ผ่อนเท่าไหร่', []))
    expect(t).toContain('🧮 ราคา ฿899,000')
    expect(t).toContain('ดาวน์ 25% = ฿224,750 · ยอดจัด ฿674,250')
    expect(t).toContain('• 72 งวด → ฿10,932/เดือน')
    expect(t).toContain('สมมติดอกเบี้ยคงที่ 2.79% ต่อปี (ร้านยังไม่ได้ตั้งเรทจริง')
  })
  it('shows a grid when down or months are not given', () => {
    const t = payAnswer(parsePaySpec('ผ่อน AION V เดือนละเท่าไหร่', vs))
    expect(t).toContain('🧮 AION V · ราคา ฿899,000')
    expect(t.split('\n').filter(l => l.startsWith('• ดาวน์')).length).toBe(3)
    expect(t).toContain('• ดาวน์ 20% (฿179,800) → 48 งวด')
    const m = payAnswer(parsePaySpec('ผ่อน AION V 60 งวด', vs))
    expect(m.split('\n').filter(l => l.startsWith('• ดาวน์')).length).toBe(5)
    expect(m).toContain('/เดือน (60 งวด)')
    const d = payAnswer(parsePaySpec('ผ่อน AION V ดาวน์ 20% ดอก 2.5', vs))
    expect(d.split('\n').filter(l => /^• \d+ งวด/.test(l)).length).toBe(4)
    expect(d).not.toContain('ค่าเริ่มต้น')
  })
  it('writes a customer-facing text without internal hints', () => {
    const t = payCustomerText(parsePaySpec('S07 ดาวน์ 20% ผ่อน 60 งวดเท่าไหร่', vs))
    expect(t.split('\n')[0]).toBe('ตารางผ่อนเบื้องต้น DEEPAL S07 Pro ราคา ฿1,299,000')
    expect(t).toContain('• 60 งวด → ')
    expect(t).toContain('*ตัวเลขประมาณการ ดอกเบี้ย 2.79% ต่อปี')
    expect(t).not.toContain('พิมพ์'); expect(t).not.toContain('รุ่นเริ่มต้น'); expect(t).not.toContain('ℹ️')
  })
  it('offers follow-ups that parse again', () => {
    const s = parsePaySpec('S07 ดาวน์ 20% ผ่อน 60 งวดเท่าไหร่', vs)
    const next = payFollowUps(s)
    expect(next).toEqual(['ผ่อน DEEPAL S07 Pro ดาวน์ 25% 60 งวด', 'ผ่อน DEEPAL S07 Pro ดาวน์ 20% 72 งวด'])
    next.forEach(q => expect(parsePaySpec(q, vs)).toMatchObject({ price: 1299000 }))
    expect(payFollowUps(parsePaySpec('ผ่อน 899000 เท่าไหร่', []))).toEqual(['ผ่อน ราคา 899000 ดาวน์ 25% 72 งวด'])
  })
})

describe('เรทไฟแนนซ์จริง (v1.0.1284)', () => {
  it('realRates เลือกต่ำสุดต่อระยะ ข้ามที่ลบ/0', async () => {
    const { realRates } = await import('./payQuestions.js')
    expect(realRates([{ name: 'ก', rates: { 60: 2.9, 72: 3.1 } }, { name: 'ข', rates: { 60: 2.69, 72: 0 } }, { name: 'ค', deleted: true, rates: { 60: 1 } }]))
      .toEqual({ 60: { rate: 2.69, name: 'ข' }, 72: { rate: 3.1, name: 'ก' } })
    expect(realRates([])).toBe(null)
  })
  it('payAnswer ใช้เรทจริงเมื่อไม่ได้พิมพ์ดอกเบี้ย · พิมพ์เองชนะ', async () => {
    const { withRealRates } = await import('./payQuestions.js')
    const banks = [{ name: 'ข', rates: { 60: 2.5 } }]
    const t = payAnswer(withRealRates(parsePaySpec('ราคา 1,000,000 ดาวน์ 20% 60 งวด ผ่อนเท่าไหร่', []), banks))
    expect(t).toContain('60 งวด → ฿15,000/เดือน') // 800,000×(1+2.5%×5)/60
    expect(t).toContain('ดอกเบี้ยต่ำสุดจากเรทไฟแนนซ์ที่ตั้งไว้ 60 งวด 2.5%')
    const own = payAnswer(withRealRates(parsePaySpec('ราคา 1,000,000 ดาวน์ 20% 60 งวด ดอก 3 ผ่อนเท่าไหร่', []), banks))
    expect(own).toContain('ดอกเบี้ยคงที่ 3% ต่อปี')
    const c = payCustomerText(withRealRates(parsePaySpec('ราคา 1,000,000 ดาวน์ 20% ผ่อนเท่าไหร่', []), [{ rates: { 48: 2.4, 60: 2.5 } }]))
    expect(c).toContain('ดอกเบี้ย 2.4–2.79% ต่อปี')
  })
})

describe('model names ending in digits (v1.0.1477)', () => {
  const vs = [{ brand: 'DEEPAL', model: 'S07', price: 1099000 }, { brand: 'DEEPAL', model: 'S05', price: 869000 }]
  it('"S07 เดือนละ" is not a 7-month term', () => {
    expect(parsePaySpec('ผ่อน S07 เดือนละเท่าไหร่', vs)).toMatchObject({ price: 1099000, months: null })
    expect(parsePaySpec('ผ่อน S05 เดือนละเท่าไหร่ ดาวน์ 20%', vs)).toMatchObject({ price: 869000, downPct: 20 })
    expect(parsePaySpec('S07 ผ่อน 72 เดือน', vs)).toMatchObject({ months: 72 })
  })
})

import { isRateQuestion } from './payQuestions.js'
import { parseRankPick } from './carPick.js'
import { parsePromoSpec, promoAnswer } from './promoQuestions.js'
describe('v1.0.1629 interest questions', () => {
  it('special-rate asks go to promos, rate-table asks stay', () => {
    expect(isRateQuestion('S07 ดอกเบี้ยพิเศษมีไหม')).toBe(false)
    expect(isRateQuestion('ดอกเบี้ย 0% มีรุ่นไหน')).toBe(false)
    expect(isRateQuestion('ดอกเบี้ยไฟแนนซ์เท่าไหร่')).toBe(true)
    expect(parseRankPick('ดอกเบี้ยถูกสุดของรุ่นไหน')).toBe(null)
    expect(parseRankPick('รุ่นไหนถูกสุด')?.by).toBe('cheap')
  })
  it('lowest sorts finance promos by rate', () => {
    const sp = parsePromoSpec('โปรดอกเบี้ยต่ำสุด', [])
    expect(sp?.lowest).toBe(true)
    const P = (t, r) => ({ type: 'finance', title: t, dateFrom: '2026-11-01', dateTo: '2026-11-30', status: 'active', rates: [{ rate: r, down: 25, months: 48 }] })
    const t = promoAnswer({ programs: [P('A', 3.5), P('B', 1.5)], spec: sp, today: '2026-11-20' }).text
    expect(t).toContain('เรียงดอกเบี้ยต่ำสุดก่อน')
    expect(t.indexOf('🏦 B')).toBeLessThan(t.indexOf('🏦 A'))
  })
})
