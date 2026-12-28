import { describe, it, expect } from 'vitest'
import { downRankAsk, downRankAnswer } from './downRank.js'
import { nextIncomeAsk, nextIncomeText } from './incomeBrief.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.3272 ดาวน์น้อย/เยอะ/ซื้อสด', () => {
  it.each([['ลูกค้าที่ดาวน์น้อย', 'low'], ['ใครดาวน์น้อยสุด', 'low'], ['ลูกค้าดาวน์ต่ำ', 'low'], ['ใครดาวน์เยอะสุด', 'high'], ['ลูกค้าที่ไม่ต้องดาวน์', 'zero'], ['ลูกค้าที่จ่ายสด', 'cash'], ['ใครซื้อสดบ้าง', 'cash'],
    ['ดาวน์เฉลี่ยเท่าไหร่', null], ['ใครยังไม่ได้วางเงินดาวน์', null], ['ลูกค้าที่ถามดาวน์น้อย', null]])('%s → %s', (q, r) => expect(downRankAsk(q)).toBe(r))
  it('LAMI กับ LINE ใช้เรื่องเดียวกัน', () => {
    expect(parseOpsSpec('ลูกค้าที่ดาวน์น้อย')).toEqual({ kind: 'downavg', rank: 'low' })
    expect(parseLineCommand('ลูกค้าที่ดาวน์น้อย')).toMatchObject({ type: 'ops', kind: 'downavg', spec: { rank: 'low' } })
    expect(parseLineCommand('ใครดาวน์เยอะสุด')).toMatchObject({ type: 'ops', kind: 'downavg', spec: { rank: 'high' } })
  })
  const bk = (n, o) => ({ custName: n, status: 'รอรถ', price: 1000000, ...o })
  const rows = [bk('ก', { down: 200000 }), bk('ข', { down: 50000 }), bk('ค', { down: 0 }), bk('ง', {}), bk('จ', { finStatus: 'ซื้อสด' }), bk('ฉ', { down: 10000, status: 'ส่งมอบแล้ว' })]
  it('เรียงตามเปอร์เซ็นต์ ไม่นับคันที่ส่งมอบแล้ว และบอกใบที่ไม่ได้กรอก', () => {
    const t = downRankAnswer(rows, { rank: 'low' }).text
    expect(t.indexOf('• ข')).toBeLessThan(t.indexOf('• ก')); expect(t).toContain('(5%)'); expect(t).not.toContain('• ฉ'); expect(t).toContain('อีก 2 ใบ')
    expect(downRankAnswer(rows, { rank: 'zero' }).n).toBe(1); expect(downRankAnswer(rows, { rank: 'cash' }).n).toBe(1)
  })
})
describe('v1.0.3272 คอมเดือนหน้า', () => {
  it.each([['เดือนหน้าจะได้คอมเท่าไหร่', true], ['ค่าคอมเดือนหน้า', true], ['คอมพิวเตอร์เดือนหน้า', false], ['รายได้ศูนย์เดือนหน้า', false], ['ค่าคอมเดือนนี้', false]])('%s', (q, y) => expect(nextIncomeAsk(q)).toBe(y))
  it('LINE เข้าใจ', () => expect(parseLineCommand('เดือนหน้าจะได้คอมเท่าไหร่')).toMatchObject({ type: 'incomemonth', next: true }))
  const outlook = { ym: '2027-01', expected: 4, expectedRaw: 4, worst: 2, best: 6 }
  const done = n => Array.from({ length: n }, () => ({ status: 'ส่งมอบแล้ว', cutDate: '2026-11-10', totalIncome: 12000, com70: 5000 }))
  it('คูณจากค่าเฉลี่ยที่กรอกจริง และไม่เดาเมื่อข้อมูลน้อย', () => {
    const t = nextIncomeText(done(3), '2026-12-28', { outlook })
    expect(t).toContain('คอมเซลส์ ≈ ฿20,000 (฿10,000–฿30,000)')
    expect(nextIncomeText(done(1), '2026-12-28', { outlook })).toContain('ยังน้อยไป')
  })
})

import { shopAsk, breakEvenText, clubText, pointsText, evMixText, washText } from './shopAsk.js'
import { normClub } from './club.js'
describe('v1.0.3272 ถามเรื่องร้าน', () => {
  it.each([['ตั้งราคาล้างรถตรงไหน', 'setting'], ['ตั้งดอกเบี้ย floor plan ตรงไหน', 'setting'], ['ราคาล้างรถเท่าไหร่', 'wash'], ['จุดคุ้มทุนกี่คัน', 'breakeven'], ['ต้องขายกี่คันถึงจะคุ้มทุน', 'breakeven'], ['ขายรถไฟฟ้ากี่เปอร์เซ็นต์', 'evmix'], ['สมาชิกระดับไหนมีกี่คน', 'club'], ['แต้มของมาลี', 'points'], ['มาลีมีกี่แต้ม', 'points'],
    ['ลูกค้าอยากได้รถไฟฟ้ากี่คน', null], ['รถไฟฟ้าวิ่งได้กี่กิโล', null], ['ดอกเบี้ยเท่าไหร่', null], ['ตั้งนัดยังไง', null], ['ซื้อรถไฟฟ้าคุ้มทุนกี่ปี', null]])('%s → %s', (q, k) => expect(shopAsk(q)?.kind || null).toBe(k))
  it('ตอบตามข้อมูล ไม่เดา', () => {
    expect(washText({ basic: { label: 'ล้าง', mins: 30 } }, {})).toContain('ยังไม่ได้ตั้งราคา')
    expect(breakEvenText({ fixed: 100000, gross: 25000, grossN: 4, service: null, actual: 3 })).toContain('ต้องขายเดือนละ 4 คัน')
    expect(breakEvenText({ fixed: null, gross: null })).toContain('ค่าใช้จ่ายร้าน')
    expect(evMixText({ n: 4, total: { BEV: 2, ICE: 1, '': 1 } })).toContain('ไฟฟ้า 100% 2 คัน (67%)')
    const club = normClub({ bahtPer: 100, tiers: [{ name: 'เงิน', min: 10 }, { name: 'ทอง', min: 500 }], rewards: [{ name: 'ล้างรถ', points: 50 }] })
    const ms = [{ name: 'มาลี ใจงาม', balance: 80, earned: 100, spend: 1, tier: club.tiers[0], next: club.tiers[1] }]
    expect(clubText(ms, club)).toContain('เงิน 1 คน')
    expect(pointsText('มาลี', ms, club)).toMatch(/80 แต้ม[\s\S]*ขาดอีก 400[\s\S]*ล้างรถ/)
    expect(pointsText('สมชาย', ms, club)).toContain('ไม่พบ')
  })
  it('ops', () => {
    expect(parseOpsSpec('ลูกค้าอาชีพไหนซื้อเยอะสุด')).toEqual({ kind: 'custgroup', by: 'occtop' })
    expect(parseOpsSpec('ไฟแนนซ์ใช้เวลากี่วัน')).toEqual({ kind: 'finbank', speed: true })
    expect(parseOpsSpec('ลูกค้าที่ยังไม่ให้เบอร์')).toEqual({ kind: 'nophone' })
  })
})
