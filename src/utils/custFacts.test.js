// (v1.0.2912) ประโยคเดียวหลายเรื่อง ต้องเก็บครบทุกช่อง
import { describe, it, expect } from 'vitest'
import { parseCustFacts, factsIn, factsLabel } from './custFacts.js'
import { parseLamiCommand, runLamiCommand } from './lamiCommands.js'
import { salesPhraseRewrite } from './salesPhrase.js'
import { silentSpec, isCollectQuestion } from './opsQuestions.js'
import { payAskName } from './payAsk.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const f = t => parseCustFacts(t)?.facts
describe('parseCustFacts', () => {
  it('รุ่น + สี + งบ + นัด', () => {
    expect(f('มานะสนใจ S07 สีขาว งบ 8 แสน')).toEqual({ model: 'S07', color: 'ขาว', budget: 800000 })
    expect(parseCustFacts('มานะสนใจ S05 โทรกลับพรุ่งนี้')).toMatchObject({ q: 'มานะ', facts: { model: 'S05' }, when: true })
    expect(f('มานะจะเอา S05 max สีดำ ดาวน์ 20% นัดพรุ่งนี้')).toEqual({ model: 'S05 max', color: 'ดำ' })
    expect(f('มานะงบ 8 แสน นัดพรุ่งนี้')).toEqual({ budget: 800000 })
  })
  it('อาชีพ รายได้ รถเทิร์น', () => {
    expect(f('มานะเป็นข้าราชการ เงินเดือน 25000 สนใจ S05')).toEqual({ model: 'S05', occupation: 'ราชการ/รัฐวิสาหกิจ', monthlyIncome: 25000 })
    expect(f('มานะมีรถเทิร์น ซิตี้ 2018 สนใจ S05')).toEqual({ model: 'S05', trade: { car: 'ซิตี้', year: 2018, mileage: 0 } })
    expect(f('มานะสนใจ S07 งบไม่เกิน 1.2 ล้าน เป็นเจ้าของกิจการ มีรถเก่าเทิร์น Vios 2015 ไมล์ 9 หมื่น มาทดลองขับเสาร์นี้')).toMatchObject({ budget: 1200000, occupation: 'ธุรกิจส่วนตัว/เจ้าของกิจการ', trade: { car: 'Vios', year: 2015, mileage: 90000 } })
  })
  it('เรื่องเดียว / คำถาม / ไม่ใช่ชื่อลูกค้า = ใช้ตัวแยกเดิม', () => {
    for (const t of ['มานะสนใจ S07 สีขาว', 'มานะงบ 8 แสน', 'มานะเงินเดือน 30000 อยากได้ S07 ไหวไหม', 'ลูกค้าสนใจ S07 งบ 8 แสน', 'แนะนำรถงบ 8 แสน สนใจ S05', 'มานะเป็น hot นัดพรุ่งนี้', 'ลีดใหม่ มานะ 0812345678 สนใจ S07 งบ 8 แสน', 'มานะไม่เอา S05 แล้ว สนใจ S07 งบ 9 แสน']) expect(parseCustFacts(t), t).toBeNull()
    expect(factsIn('ไม่สนใจ S05 แล้ว')).toEqual({})
    expect(factsIn('ถ้าสีขาวมาค่อยคุย')).toEqual({})
  })
  it('LINE เข้าคำสั่งเดียว', () => {
    expect(parseLineCommand('มานะสนใจ S07 สีขาว งบ 8 แสน')).toMatchObject({ type: 'custfacts', q: 'มานะ' })
    expect(parseLineCommand('มานะสนใจ S07 สีขาว')).toMatchObject({ type: 'interest', color: 'ขาว' })
    expect(parseLineCommand('คุยกับมานะแล้ว เป็นข้าราชการ มีรถเทิร์น Vios 2015')).toMatchObject({ type: 'touch', q: 'มานะ' })
  })
})
describe('LAMI การ์ดเดียวเก็บครบ', () => {
  const c = { id: 'c1', firstName: 'มานะ', lastName: 'ทดสอบ', stage: 'lead', phone: '0800000000' }
  const run = async cmd => {
    const w = []
    const db = { updateDocData: async (col, id, d) => { w.push([col, d]) }, createDoc: async (col, d) => { w.push([col, d]) }, listDocs: async () => [] }
    const msg = await runLamiCommand({ ...cmd, today: '2026-12-24' }, { me: 'วิภา', db })
    return { w, msg }
  }
  it('รุ่น สี งบ อาชีพ รถเทิร์น + นัด', async () => {
    const cmds = parseLamiCommand('มานะสนใจ S05 สีขาว งบ 8 แสน มีรถเทิร์น Vios 2015 โทรกลับพรุ่งนี้ 10 โมง', [c], '2026-12-24')
    expect(cmds).toHaveLength(1)
    expect(cmds[0]).toMatchObject({ kind: 'facts', next: { dueDate: '2026-12-25', time: '10:00' } })
    const { w, msg } = await run({ ...cmds[0], customer: { ...c } })
    expect(w.find(x => x[0] === 'customers')[1]).toMatchObject({ interestedColor: 'ขาว', budget: 800000 })
    expect(w.find(x => x[0] === 'trade_ins')[1]).toMatchObject({ oldCar: 'Vios 2015', status: 'appraisal', customerId: 'c1' })
    expect(w.find(x => x[0] === 'followups')[1]).toMatchObject({ dueDate: '2026-12-25', time: '10:00' })
    expect(w.find(x => x[0] === 'customer_notes')[1].text).toContain('งบ 8 แสน')
    expect(msg).toContain('งบ 800,000')
  })
  it('บันทึกผลโทร + งบ/สี', async () => {
    const cmds = parseLamiCommand('โทรหามานะแล้ว สนใจ S05 สีขาว งบ 8 แสน', [c], '2026-12-24')
    expect(cmds[0]).toMatchObject({ kind: 'log', facts: { color: 'ขาว', budget: 800000 } })
    const { w } = await run({ ...cmds[0], customer: { ...c } })
    expect(w.some(x => x[0] === 'customers' && x[1].budget === 800000)).toBe(true)
  })
})
describe('คำถามเซลส์ที่เดิมตอบไม่ได้', () => {
  it('เขียนใหม่เป็นคำสั่งที่มี', () => {
    const R = { 'รถลูกค้าฉันคันไหนมาแล้ว': 'ใครรอส่งมอบ', 'ลูกค้าฉันใครไฟแนนซ์ผ่านแล้ว': 'ใครไฟแนนซ์ผ่านแล้วบ้าง', 'ลูกค้าที่ฉันนัดไว้วันนี้': 'วันนี้มีนัดอะไรบ้าง', 'ใครใกล้จะจอง': 'ลูกค้าคนไหนใกล้ปิดได้', 'S07 ฟรีอะไรบ้าง': 'โปร S07', 'ขอใบเสนอ S07 ดาวน์ 20%': 'ผ่อน S07 ดาวน์ 20%', 'จองคิวรถทดลองขับ S07 เสาร์นี้ 10 โมง': 'เสาร์นี้ใครทดลองขับบ้าง', 'คิวทดลองขับวันเสาร์': 'เสาร์นี้ใครทดลองขับบ้าง', 'ฉันโทรไปกี่คนแล้ววันนี้': 'สรุปวันนี้ของฉัน', 'ลูกค้าที่สนใจ S07 ของฉัน': 'ลูกค้าที่สนใจ S07' }
    for (const [a, b] of Object.entries(R)) expect(salesPhraseRewrite(a), a).toBe(b)
  })
  it('ค้างเงิน / เงียบ', () => {
    expect(isCollectQuestion('ลูกค้าคนไหนยังค้างเงิน')).toBe(true)
    expect(payAskName('วิภาค้างเงินเท่าไหร่')).toBe('วิภา')
    expect(silentSpec('ใครเงียบเกิน 3 วัน')).toEqual({ min: 3, silent: true })
    expect(silentSpec('มานะเงียบไป 3 วัน')).toBeNull()
  })
  it('ป้ายกำกับ', () => expect(factsLabel({ model: 'S05', color: 'ขาว', budget: 800000 })).toBe('🚗 S05 · สีขาว · งบ 800,000'))
})
