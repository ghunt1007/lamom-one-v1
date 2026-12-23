import { describe, it, expect } from 'vitest'
import { custAsk, custAskLine } from './custAsk.js'
import { custWorkAsk } from './custWork.js'
import { carPromo } from './promoQuestions.js'
import { waitSlips, waitSlipLine, waitSlipList, waitFins } from './docWait.js'
import { parseLamiCommand } from './lamiCommands.js'
import { accAnswer, insuranceAnswer } from './opsQuestions.js'
import { signDayAsk, signDayAnswer } from './signDay.js'
import { finDayAnswer } from './finDay.js'
import { aiDocsHaveLines } from './finDocList.js'
import { lineOpsAnswer } from '../../workers/lineOps.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const T = '2026-12-24', cu = { id: 'c1', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0820000005', assignedTo: 'มานะ', interestedModel: 'S07' }
const slipDoc = { id: 'd1', category: 'payment_slip', status: 'saved', createdAt: '2026-12-24T03:00:00.000Z', savedTo: { customerId: 'c1', waitBk: { slip: { amount: 5000, bank: 'SCB', date: T } } } }
const finDoc = { id: 'd2', category: 'finance_result', status: 'saved', createdAt: '2026-12-23T18:00:00.000Z', savedTo: { customerId: 'c1', finAns: { bank: 'กสิกร', result: 'rejected' } } }

describe('v1.0.2942 โยนเอกสารแล้วถามได้ทันที', () => {
  it('เทียบกับร้านไหน', () => {
    for (const q of ['สมศรีเทียบกับร้านไหน', 'สมศรีไปดูร้านไหนมา', 'ร้านอื่นเสนอสมศรีเท่าไหร่', 'สมศรีได้ใบเสนอร้านอื่นเท่าไหร่']) expect(custAsk(q), q).toEqual({ who: 'สมศรี', topic: 'rival' })
    expect(custAsk('ใครเทียบกับร้านไหนบ้าง')).toBeNull()
    expect(parseLineCommand('สมศรีเทียบกับร้านไหน')).toMatchObject({ type: 'find', q: 'สมศรี', ask: 'rival' })
    expect(custAskLine('rival', { rivalText: '🥊 ร้านอื่น · BYD Seal' })).toBe('🥊 ร้านอื่น · BYD Seal')
    expect(custAskLine('rival', {})).toContain('ยังไม่มีใบเสนอร้านอื่น')
  })
  it('นัดศูนย์ที่จะถึงมาก่อนรอบเช็คระยะ', () => {
    const reminders = [{ phone: cu.phone, dueDate: '2026-11-24', detail: 'ครบ 10,000 กม.' }]
    const appts = [{ phone: cu.phone, date: '2026-12-28', time: '10:00', type: 'เช็กระยะ', status: 'scheduled' }, { phone: cu.phone, date: '2026-12-26', status: 'cancelled' }]
    expect(custAskLine('service', { c: cu, reminders, appts, today: T })).toBe('📅 นัดเข้าศูนย์ 28/12/2569 10:00 น. · เช็กระยะ')
    expect(custAskLine('service', { c: cu, reminders, appts: [{ ...appts[0], phone: '0811111111' }], today: T })).toContain('ครบ')
  })
  it('ฟิล์มรับประกันถึงเมื่อไหร่ · เคลมรถชนไม่ใช่ชื่อคน', () => {
    expect(custWorkAsk('ฟิล์มมาลีรับประกันถึงเมื่อไหร่')).toEqual({ cust: 'มาลี', topic: 'gear' })
    expect(custWorkAsk('เคลมรถชนถึงไหนแล้ว')).toBeNull()
    expect(custWorkAsk('เคลมมาลีถึงไหนแล้ว')).toEqual({ cust: 'มาลี', topic: 'claim' })
    expect(parseLineCommand('เคลมรถชนถึงไหนแล้ว')).toMatchObject({ type: 'ops', kind: 'claim' })
  })
  it('แคมเปญวันนี้ในคำตอบราคา/ค่างวด', () => {
    const p = { type: 'brand', title: 'ลด', amount: 30000, dateFrom: '2026-12-01', dateTo: '2026-12-31', models: ['S07'], brand: 'DEEPAL', active: true }
    const r = carPromo([p], { car: 'Deepal S07 (2026) Pro (รุ่นเริ่มต้น)', price: 1099000, today: T })
    expect(r.cash).toBe(30000)
    expect(r.text).toBe('🎁 แคมเปญวันนี้: ส่วนลดรวม 30,000 บาท (ถึง 31/12/2569)\n💰 หักส่วนลดแล้วเหลือ ฿1,069,000')
    expect(carPromo([p, { ...p, title: 'ลดเพิ่ม', amount: 10000 }], { car: 'Deepal S07', price: 1099000, today: T }).text).toContain('ถ้าใช้ร่วมกันได้ทั้งหมด')
    expect(carPromo([p], { car: 'Deepal S05', price: 1, today: T }).text).toBe('')
    expect(carPromo([{ ...p, dateTo: '2026-12-20' }], { car: 'Deepal S07', today: T }).text).toBe('')
    expect(carPromo([{ ...p, type: 'margin' }], { car: 'Deepal S07', today: T }).text).toBe('')
  })
  it('สลิปที่มาก่อนใบจอง', () => {
    expect(waitSlips([slipDoc], [cu])[0]).toMatchObject({ name: 'วิภา ทดสอบ', amount: 5000 })
    expect(waitSlipLine([slipDoc], cu)).toContain('💸 ส่งสลิปแล้ว ฿5,000 · SCB · 24/12/2569')
    expect(waitSlipLine([{ ...slipDoc, savedTo: { customerId: 'c1', waitBk: null } }], cu)).toBe('')
    expect(waitSlipList([slipDoc], [])).toBe('') // ลูกค้าคนอื่นไม่เห็น
    const raw = { bookings: [], customers: [cu], ai_documents: [slipDoc] }
    expect(lineOpsAnswer('slipwait', {}, raw, T, () => true)).toContain('วิภา ทดสอบ · ฿5,000')
    expect(lineOpsAnswer('slipwait', {}, raw, T, () => false)).not.toContain('วิภา')
  })
  it('ผลไฟแนนซ์วันนี้ ที่ยังไม่มีใบยื่น (นับวันแบบเวลาไทย)', () => {
    const waits = waitFins([finDoc], [cu])
    expect(waits[0]).toMatchObject({ day: T, ok: false })
    expect(finDayAnswer({ back: 0 }, { waits }, T).text).toContain('วิภา ทดสอบ · กสิกร · S07 · ยังไม่มีใบยื่น/ใบจองในแอป')
    expect(finDayAnswer({ back: 0 }, { waits, apps: [{ status: 'rejected', resultAt: T, custName: 'วิภา ทดสอบ', phone: cu.phone, bank: 'กสิกร' }] }, T).n).toBe(1)
  })
  it('กรมธรรม์ที่เคยต่อแล้ว ใกล้หมดรอบใหม่ต้องขึ้น', () => {
    const p = { customerName: 'มาลี', status: 'renewed', expiryDate: '2027-01-10' }
    expect(insuranceAnswer([p, { ...p, customerName: 'ไกล', expiryDate: '2027-12-01' }, { ...p, customerName: 'เลิก', status: 'cancelled' }], { today: T })).toMatchObject({ n: 1 })
  })
  it('นัดเซ็นสัญญาวันนี้/พรุ่งนี้/สัปดาห์นี้', () => {
    expect(signDayAsk('ใครต้องเซ็นสัญญาวันนี้')).toEqual({ day: 'today' })
    expect(signDayAsk('นัดเซ็นสัปดาห์นี้มีใครบ้าง')).toEqual({ day: 'week' })
    expect(signDayAsk('มานะเซ็นสัญญาหรือยัง')).toBeNull()
    const b = { custName: 'ฝน', model: 'S07', status: 'รอส่งมอบ', finStatus: 'ผ่าน' }
    const t = signDayAnswer({ day: 'today' }, [{ ...b, signDate: T }, { ...b, custName: 'นิด' }, { ...b, custName: 'สด', finStatus: 'ซื้อสด' }, { ...b, custName: 'จบ', status: 'ส่งมอบแล้ว', signDate: T }], T).text
    expect(t).toContain('วันนี้ (24/12/2569) 1 ราย\n• ฝน')
    expect(t).toContain('ยังไม่ลงวันเซ็น 1 ราย')
    expect(t).not.toMatch(/สด|จบ/)
  })
  it('คำพูดเซลส์ที่ LINE เคยตอบไม่ได้', () => {
    const p = t => parseLineCommand(t)
    expect(p('มานะได้คิวรถเมื่อไหร่')).toMatchObject({ q: 'มานะ', ask: 'delivery' })
    expect(p('รถมานะจดทะเบียนเสร็จยัง')).toMatchObject({ q: 'มานะ', ask: 'plate' })
    expect(p('มานะจ่ายดาวน์ครบยัง')).toMatchObject({ q: 'มานะ', pay: true })
    expect(p('ไฟแนนซ์มานะรอมากี่วันแล้ว')).toMatchObject({ q: 'มานะ', ask: 'fin' })
    expect(p('พรมปูพื้น S07 ราคา')).toMatchObject({ type: 'acc' })
    expect(p('S05 รุ่นไหนคุ้มสุด')).toMatchObject({ type: 'model' })
    expect(p('มานะขอเลื่อนจ่ายดาวน์')).toMatchObject({ type: 'note' })
    expect(p('ใครต้องเซ็นสัญญาพรุ่งนี้')).toMatchObject({ type: 'ops', kind: 'signday' })
    expect(p('พรมปูพื้นราคาเท่าไหร่')).toMatchObject({ type: 'acc' })
  })
  it('ของแต่งชื่อใกล้เคียง · จดว่าขอเลื่อนจ่ายดาวน์ใน LAMI', () => {
    const t = accAnswer([{ name: 'พรมรถยนต์ Premium', price: 4500 }, { name: 'กล้อง', price: 1 }], { words: ['พรมปูพื้น'] }).text
    expect(t).toContain('พรมรถยนต์ Premium — 4,500'); expect(t).not.toContain('กล้อง')
    expect(parseLamiCommand('จด มาลี ขอเลื่อนจ่ายดาวน์', [{ id: 'a', firstName: 'มาลี', stage: 'pp' }], T)[0]?.kind).toBe('note')
  })
  it('ประเภทเอกสารที่ AI อ่านได้ ใช้ติ๊กรายการ แม้ชื่อเรื่องไม่ได้บอก', () => {
    const l = aiDocsHaveLines({ id: 'c1' }, [{ category: 'customer_doc', status: 'saved', title: 'เอกสารของวิภา', summary: '', savedTo: { customerId: 'c1', docTypes: ['บัตรประชาชน'] } }])
    expect(l[0]).toContain('✅ บัตรประชาชน')
  })
})
