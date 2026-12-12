import { describe, it, expect } from 'vitest'
import { salesSignals } from './salesBoost.js'
import { heuristicScore } from './leadScore.js'

const c = { id: 'c1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0811111111', stage: 'pp', temperature: 'warm' }
const now = Date.now()

describe('salesSignals (v1.0.2119)', () => {
  it('no ctx = no change', () => {
    expect(salesSignals(c, {})).toEqual({ adj: 0, signals: [] })
    expect(heuristicScore(c, now).score).toBe(heuristicScore(c, now, { sales: {} }).score)
  })
  it('finance approved + quote accepted + test drive done + trade-in', () => {
    const r = salesSignals(c, {
      finApps: [{ customerId: 'c1', status: 'approved', bank: 'KBank' }],
      quotes: [{ phone: '081-111-1111', status: 'accepted' }],
      testDrives: [{ customerName: 'วิภา ทดสอบ', status: 'done' }],
      tradeIns: [{ customerId: 'c1', offerPrice: 300000, status: 'offered', date: '2026-12-01' }],
    })
    expect(r.adj).toBe(20 + 15 + 10 + 5)
    expect(r.signals[0]).toContain('อนุมัติ')
  })
  it('rejected finance lowers score', () => {
    const r = salesSignals(c, { finApps: [{ customerId: 'c1', status: 'rejected' }] })
    expect(r.adj).toBe(-15)
  })
  it('other customers rows ignored', () => {
    const r = salesSignals(c, { quotes: [{ customerId: 'zz', status: 'accepted' }], testDrives: [{ customerName: 'สมชาย', status: 'done' }] })
    expect(r.adj).toBe(0)
  })
  it('heuristicScore puts sales signals first and raises score', () => {
    const base = heuristicScore(c, now).score
    const s = heuristicScore(c, now, { sales: { finApps: [{ customerId: 'c1', status: 'submitted' }] } })
    expect(s.score).toBe(base + 10)
    expect(s.signals[0]).toContain('ยื่นไฟแนนซ์')
  })
})

describe('heuristicScore boost option (v1.0.2123)', () => {
  it('uses precomputed boost', () => {
    const base = heuristicScore(c, now).score
    expect(heuristicScore(c, now, { boost: { adj: 15, signals: ['📄 ตกลงใบเสนอราคาแล้ว'] } }).score).toBe(Math.min(100, base + 15))
  })
})

import { tradeInBadge } from './tradeInQuote.js'
describe('tradeInBadge (v1.0.2129)', () => {
  const c = { id: 'c1', firstName: 'วิภา', lastName: 'ทดสอบ' }
  it('states', () => {
    expect(tradeInBadge([], c)).toBe(null)
    expect(tradeInBadge([{ customerId: 'c1', status: 'appraisal' }], c).text).toBe('🚘 รอประเมินเทิร์น')
    expect(tradeInBadge([{ customerId: 'c1', status: 'offered', offerPrice: 330000, outstandingLoan: 50000 }], c).text).toBe('🚘 เทิร์น ฿280k')
    expect(tradeInBadge([{ customer: 'วิภา ทดสอบ', status: 'accepted', offerPrice: 300000 }], c)).toMatchObject({ text: '🚘 เทิร์นตกลง ฿300k', color: 'success' })
    expect(tradeInBadge([{ customerId: 'c1', status: 'declined', offerPrice: 1 }], c)).toBe(null)
  })
})

import { tradeInTip } from './tradeInQuote.js'
describe('tradeInTip (v1.0.2140)', () => {
  const c = { id: 'c1', firstName: 'วิภา' }
  it('cases', () => {
    expect(tradeInTip([{ customerId: 'c1', status: 'appraisal' }], c)).toContain('"รถเทิร์นวิภา 3 แสน"')
    expect(tradeInTip([{ customerId: 'c1', status: 'offered', offerPrice: 300000 }], c)).toContain('"วิภาตกลงราคาเทิร์น"')
    expect(tradeInTip([{ customerId: 'c1', status: 'accepted', offerPrice: 300000 }], c)).toBe('')
    expect(tradeInTip([], c)).toBe('')
  })
})
