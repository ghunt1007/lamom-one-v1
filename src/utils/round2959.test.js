import { describe, it, expect } from 'vitest'
import { moreAsk, usedCarsAnswer, commRuleAnswer, carCommission, referPayAnswer, referRankAnswer } from './moreAsk.js'
import { calcCommission } from '../pages/finance/CommissionRules.js'
import { parseOpsSpec } from './opsQuestions.js'
import { salesAlias } from './salesPhrase.js'
import { howtoAsk } from './saleHowto.js'
import { docHelpText } from './docHelp.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const RULES = [{ key: 'tiered_monthly', name: 'ขั้นบันไดรายเดือน', type: 'tiered', active: true, tiers: [{ from: 1, to: 3, amt: 5000 }, { from: 4, to: 6, amt: 7000 }, { from: 7, to: 99, amt: 10000 }] }, { key: 'per_unit_base', name: 'ต่อคัน', type: 'per_unit', value: 4000, active: true }, { key: 'finance_percent', name: 'คอมไฟแนนซ์', type: 'percent', base: 'finance', value: 2, active: true }]
describe('v1.0.2959', () => {
  it('จับคำถาม', () => {
    const K = { 'รถมือสองมีกี่คัน': 'usedcars', 'รถมือสองมีคันไหนพร้อมขาย': 'usedcars', 'รับซื้อรถเก่ามากี่คันเดือนนี้': 'usedcars', 'ค่าคอมต่อคันเท่าไหร่': 'commrule', 'ขาย 5 คันได้ค่าคอมเท่าไหร่': 'commrule', 'ค่าแนะนำเพื่อนใครยังไม่จ่าย': 'referpay', 'ใครแนะนำเพื่อนเยอะสุด': 'referrank' }
    for (const [q, k] of Object.entries(K)) { expect(parseOpsSpec(q)?.kind, q).toBe(k); expect(parseLineCommand(q), q).toMatchObject({ type: 'ops', kind: k }) }
    expect(moreAsk('ขาย 5 คันได้ค่าคอมเท่าไหร่').units).toBe(5)
    for (const q of ['ลูกค้าสนใจรถมือสอง', 'ค่าคอมเดือนนี้', 'ลูกค้าที่ควรขอให้แนะนำเพื่อน', 'ขายได้กี่คันเดือนนี้', 'มาลีมีรถมือสองมาเทิร์น']) expect(moreAsk(q), q).toBe(null)
  })
  it('ค่าคอมคิดตรงกับหน้าค่าคอมจริง', () => {
    for (const n of [1, 3, 5, 9]) expect(carCommission(n, RULES)).toBe(calcCommission({ units: n }, RULES).total)
    const flat = RULES.slice(1); expect(carCommission(3, flat)).toBe(calcCommission({ units: 3 }, flat).total)
    const t = commRuleAnswer(RULES, { units: 5 }).text
    expect(t).toContain('฿29,000'); expect(t).not.toContain('ต่อคัน:'); expect(t).toContain('คันที่ 7 ขึ้นไป')
    expect(commRuleAnswer([], {}).text).toContain('ยังไม่ได้ตั้ง')
  })
  it('รถมือสองไม่บอกราคาที่รับซื้อ', () => {
    const c = [{ brand: 'Honda', model: 'City', year: 2018, status: 'for_sale', asking: 299000, appraisal: 251234, km: 80000 }, { brand: 'Toyota', model: 'Yaris', status: 'inspection', appraisal: 200000, date: '2026-12-05' }]
    const t = usedCarsAnswer(c, { today: '2026-12-24' }).text
    expect(t).toContain('฿299,000'); expect(t).not.toContain('251'); expect(t).toContain('รอตั้งราคา 1')
    expect(usedCarsAnswer(c, { today: '2026-12-24', month: true }).text).toContain('รับเข้า 1 คัน')
  })
  it('ค่าแนะนำเพื่อน', () => {
    const r = [{ referrer: 'เอก', referee: 'บี', refereePhone: '0810000001', reward: 3000, status: 'pending', submitDate: '2026-11-01' }, { referrer: 'เอก', referee: 'ซี', refereePhone: '0810000002', status: 'pending' }, { referrer: 'ดี', referee: 'อี', status: 'paid' }]
    const t = referPayAnswer(r, [{ id: '1', phone: '0810000001', status: 'ส่งมอบแล้ว', bookingDate: '2026-11-10' }]).text
    expect(t).toContain('จ่ายค่าแนะนำได้แล้ว 1'); expect(t).toContain('เพื่อนยังไม่จอง')
    expect(referRankAnswer(r).text).toContain('1. เอก · แนะนำ 2 คน')
  })
  it('นัดโทรใหม่ถูกวัน · นัดส่งมอบเป็นคำสั่ง · ไม่ชอบบางจุดยังไม่ใช่ไม่สนใจ', async () => {
    expect(parseLineCommand('มาลีไม่ว่างวันนี้โทรใหม่พรุ่งนี้')).toMatchObject({ type: 'touch', q: 'มาลี', when: 'พรุ่งนี้' })
    expect(parseLineCommand('มาลีลองขับแล้วไม่ชอบเบาะแข็ง').result).toBe('maybe'); expect(parseLineCommand('มาลีลองขับแล้วไม่ชอบเลย').result).toBe('notinterested')
    expect(parseLineCommand('มาลีรับใบเสนอแล้วขอคิดก่อน')).toMatchObject({ type: 'quoteresult', act: 'think', q: 'มาลี' })
    expect(parseLineCommand('ไฟแนนซ์มาลีไม่ผ่านทำไงต่อ')).toMatchObject({ type: 'howto', what: 'finfail' })
    const { priorityCommands } = await import('./lamiCommandCard.js')
    const c = await priorityCommands('นัดส่งมอบมาลีวันเสาร์', Promise.resolve([{ id: 'c1', firstName: 'มาลี', lastName: 'ใจดี', phone: '0810000001', bookingId: 'b1', stage: 'booking' }]))
    expect(c[0]).toMatchObject({ kind: 'deliv' })
    expect(await priorityCommands('นัดส่งมอบวันเสาร์มีใครบ้าง', Promise.resolve([]))).toEqual([])
  })
  it('คำพูดใหม่', () => {
    expect(howtoAsk('อ่านสลิปได้ไหม')).toBe('doc:สลิป'); expect(howtoAsk('โยนรูปบัตรประชาชนแล้วเก็บไว้ไหม')).toBe('doc:*keep'); expect(docHelpText('*keep')).toContain('ไม่เก็บ')
    expect(parseOpsSpec('ใบไหนอ่านไม่ออก')).toMatchObject({ kind: 'docask', mode: 'failed' })
    for (const [a, b] of [['ใครส่งเอกสารครบแล้ว', { kind: 'findocswho', ready: true }], ['แคมเปญที่โยนวันนี้มีอะไรบ้าง', { kind: 'docask', cat: 'campaign' }]]) expect(parseOpsSpec(salesAlias(a)), a).toMatchObject(b)
    expect(salesAlias('รายได้ในเอกสารมาลีเท่าไหร่')).toBe('มาลีรายได้เท่าไหร่')
  })
})
