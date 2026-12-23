// (v1.0.2914) คำที่เซลส์ใช้จริง · ประเด็นคุยจากสเปคจริง · คิดดาวน์จากค่างวดที่ไหว
import { describe, it, expect } from 'vitest'
import { salesAlias } from './salesPhrase.js'
import { storyTip } from './storyTips.js'
import { worryLines, parseModelSpec, modelAnswer } from './modelQuestions.js'
import { parsePaySpec, payAnswer, parsePayCustomer } from './payQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const V = [{ brand: 'Deepal', model: 'S05', variant: 'LITE', price: 799000, year: 2026, fuel: 'BEV', range: 450, battery: '56 kWh', chargeAC: 7, chargeTime: 'DC 30→80% 15 นาที', seats: 5, warranty: '5 ปี/150,000 km (Battery 8 ปี/180,000 km)' }]
describe('v1.0.2914 คำพูดจริง → คำสั่งที่มีอยู่', () => {
  it.each([
    ['มานะขอดูตารางผ่อน', 'ผ่อนมานะ'], ['ตารางผ่อนมานะ', 'ผ่อนมานะ'], ['คันไหนมีของพร้อมส่ง', 'รถพร้อมขาย'], ['ลูกค้าที่รอ S05 มีใครบ้าง', 'ใบจอง S05 ที่รอรถ'],
    ['อาทิตย์นี้นัดใครไว้บ้าง', 'นัดสัปดาห์นี้'], ['ใครค้างมัดจำ', 'ใครยังไม่จ่ายเงินจอง'], ['ใครรออนุมัติไฟแนนซ์', 'ใครรอไฟแนนซ์'], ['ขอข้อความตามมานะ', 'ช่วยเขียนข้อความตามมานะ'],
    ['ออกรถใช้เอกสารอะไรบ้าง', 'เอกสารไฟแนนซ์ใช้อะไรบ้าง'], ['อาชีพอิสระใช้เอกสารอะไร', 'เอกสารไฟแนนซ์ อาชีพอิสระ'], ['เลื่อนนัดมานะเป็นวันเสาร์', 'เลื่อนมานะเป็นวันเสาร์'], ['ส่งรูป S05 ให้มานะ', 'S05 สเปค รูป'],
  ])('%s', (a, b) => expect(salesAlias(a)).toBe(b))
  it.each(['เลื่อนนัดทดลองขับ มานะ พรุ่งนี้', 'ผ่อน S05 ดาวน์ 20%', 'ลูกค้าขอผ่อน', 'รถพร้อมขาย', 'นัดมานะพรุ่งนี้', 'ใครรอไฟแนนซ์'])('ไม่แตะ %s', t => expect(salesAlias(t)).toBe(t))
  it('LINE', () => {
    expect(parseLineCommand('เลื่อนนัดมานะไปพรุ่งนี้บ่ายสอง')).toMatchObject({ type: 'apptchange', act: 'move', q: 'มานะ', when: 'พรุ่งนี้', time: '14:00' })
    expect(parsePayCustomer('ผ่อนมานะ')).toMatchObject({ q: 'มานะ' })
  })
})
describe('v1.0.2914 ค่างวด', () => {
  it('ดาวน์เป็นบาท = ยอดตรงที่พิมพ์', () => expect(payAnswer(parsePaySpec('S05 ดาวน์ 150000 60 งวด', V))).toContain('ดาวน์ 18.8% = ฿150,000'))
  it('เดือนละหมื่น ต้องดาวน์เท่าไหร่', () => expect(payAnswer(parsePaySpec('S05 ผ่อนเดือนละหมื่นดาวน์เท่าไหร่', V))).toContain('ค่างวดไม่เกิน ฿10,000'))
})
describe('v1.0.2914 ประเด็นคุยจากสเปคจริง', () => {
  it('แบต ชาร์จ ระยะ', () => {
    expect(worryLines('กังวลเรื่องแบต', 'DEEPAL S05', V)).toContain('8 ปี/180,000 km')
    expect(worryLines('อยู่คอนโด', 'S05', V)).toContain('DC 30→80%')
    expect(worryLines('ขับวันละ 100 กิโล', 'S05', V)).toContain('ราว 3 วัน')
    expect(worryLines('กังวลเรื่องแบต', '', V)).toBe('')
    expect(worryLines('ชอบมาก', 'S05', V)).toBe('')
  })
  it('ไม่มีข้อมูลก็บอกตรงๆ', () => {
    expect(JSON.stringify(modelAnswer(parseModelSpec('ค่าประกัน S05 เท่าไหร่', V), V))).toContain('ยังไม่มีตัวเลขในระบบ')
    expect(JSON.stringify(modelAnswer(parseModelSpec('แบต S05 เปลี่ยนเท่าไหร่', V), V))).toContain('ยังไม่มีราคาเปลี่ยนแบต')
    expect(JSON.stringify(modelAnswer(parseModelSpec('S05 รับประกันแบตกี่ปี', V), V))).toContain('ประกันแบต')
  })
  it('ขั้นต่อไป', () => {
    const o = { first: 'มานะ', model: 'DEEPAL S07' }
    expect(storyTip('เทียบกับ BYD Atto 3', o)).toContain('เทียบ DEEPAL S07 กับ BYD Atto 3')
    expect(parseLineCommand(storyTip('รอโบนัส', o).split(': ')[1])).toMatchObject({ type: 'plan', q: 'มานะ' })
    expect(storyTip('โอเคราคานี้', o)).toContain('ใบเสนอ มานะ ตกลง')
    expect(storyTip('รอรถ', o)).toBe('')
  })
})
