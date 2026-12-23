import { describe, it, expect } from 'vitest'
import { programRates, bestProgramRate, withProgramBanks } from './liveRates.js'
import { ratesAnswer, withRealRates, payAnswer, parsePaySpec, realRates, payCustomerText } from './payQuestions.js'
import { budgetText } from './budgetPick.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const T = '2026-12-24'
const P = [
  { id: 'a', type: 'finance', title: 'S07 ดอกพิเศษ', brand: 'DEEPAL', models: ['S07'], financeCo: 'กสิกร', dateFrom: '2026-12-01', dateTo: '2026-12-31', status: 'active', rates: [{ down: 25, months: 48, rate: 1.59 }, { down: 25, months: 60, rate: 1.99 }, { down: 15, months: 60, rate: 2.49 }] },
  { id: 'b', type: 'finance', title: 'S05', brand: 'DEEPAL', models: ['S05'], financeCo: 'TTB', dateFrom: '2026-12-01', dateTo: '', status: 'active', rates: [{ down: 30, months: 48, rate: 0 }] },
  { id: 'c', type: 'finance', title: 'หมดแล้ว', brand: 'DEEPAL', models: ['S07'], financeCo: 'SCB', dateFrom: '2026-10-01', dateTo: '2026-10-31', status: 'active', rates: [{ down: 0, months: 60, rate: 0.5 }] },
  { id: 'd', type: 'finance', title: 'BYD', brand: 'BYD', models: [], financeCo: 'KKP', dateFrom: '2026-12-01', dateTo: '', status: 'active', rates: [{ down: 0, months: 60, rate: 0.9 }] },
]
const CARS = [{ id: 'x', brand: 'DEEPAL', model: 'S07', variant: 'Pro', price: 1000000, year: 2026 }]

describe('ดอกเบี้ยจากแคมเปญ', () => {
  it('เอาเฉพาะที่ใช้ได้วันนี้ ตรงรุ่น และดาวน์ถึงเกณฑ์', () => {
    const r = programRates(P, { car: 'Deepal S07 (รุ่นเริ่มต้น)', today: T })
    expect(new Set(r.map(x => x.name))).toEqual(new Set(['กสิกร']))
    expect(bestProgramRate(r, 60, 20).rate).toBe(2.49)
    expect(bestProgramRate(r, 60, 25).rate).toBe(1.99)
    expect(bestProgramRate(r, 60, 10)).toBeNull()
    expect(bestProgramRate(r, 84, 40)).toBeNull()
  })
  it('ค่างวดใช้เรทตามดาวน์แต่ละแถว ไม่เอาเรทดาวน์ 25% ไปคิดดาวน์ 15%', () => {
    const s = withRealRates(parsePaySpec('ผ่อน S07 60 งวด', CARS), [], P, T), t = payAnswer(s)
    const m = (d, r) => Math.round((1e6 * (1 - d / 100)) * (1 + r / 100 * 5) / 60).toLocaleString('en-US')
    expect(t).toContain(m(15, 2.49)); expect(t).toContain(m(25, 1.99)); expect(t).toContain(m(10, 2.79))
    expect(t).toContain('กสิกร'); expect(t).toContain('31/12/2569'); expect(t).not.toContain('พิมพ์ "ดอก')
    expect(payCustomerText(s)).toContain('1.99%–2.79%'.replace('%–', '–'))
  })
  it('เรทที่ตั้งเองต่ำกว่า = ใช้ตัวนั้น · พิมพ์ดอกเอง = ใช้ที่พิมพ์', () => {
    const banks = [{ name: 'ออโต้', rates: { 60: 1.5 } }]
    expect(payAnswer(withRealRates(parsePaySpec('ผ่อน S07 ดาวน์ 25% 60 งวด', CARS), banks, P, T))).toContain('60 งวด 1.5%')
    expect(withRealRates(parsePaySpec('ผ่อน S07 ดาวน์ 25% 60 งวด ดอก 3', CARS), banks, P, T).prog).toBeUndefined()
  })
  it('คำตอบเรท: ตามรุ่น · รุ่นที่ไม่มี บอกรุ่นอื่น · 0% นับเป็นเรทจริง', () => {
    expect(ratesAnswer([], P, { q: 'ดอกเบี้ย S07 เท่าไหร่', today: T })).toMatch(/S07[\s\S]*ดาวน์ 25% ขึ้นไป: 48 งวด 1\.59% · 60 งวด 1\.99%[\s\S]*ถูกสุด: กสิกร 1\.59%/)
    expect(ratesAnswer([], P, { q: 'ดอกเบี้ยต่ำสุด', today: T })).toContain('ถูกสุด: TTB 0%')
    expect(ratesAnswer([], P.slice(0, 1), { q: 'ดอกเบี้ย L07', today: T })).toContain('ยังไม่มีดอกเบี้ยพิเศษของ L07')
    expect(ratesAnswer([], [], { today: T })).toContain('ยังไม่ได้ตั้งเรท')
    expect(realRates(withProgramBanks([], P, { car: 'DEEPAL S05', today: T, down: 30 }))[48].rate).toBe(0)
  })
  it('งบ/รายได้ → ใช้เรทแคมเปญของรุ่นนั้น', () => expect(budgetText({ monthly: 14000 }, CARS, { months: 60, programs: P, today: T })).toContain('ดอกเบี้ย 2.49%'))
  it('LINE', () => { for (const q of ['แบงก์ไหนดอกถูกสุด', 'ไฟแนนซ์ไหนดอกต่ำสุด S05', 'ดอกเบี้ย S07 เท่าไหร่']) expect(parseLineCommand(q), q).toMatchObject({ type: 'rates', q }) })
})
