import { describe, it, expect } from 'vitest'
import { shopLookAsk, licExpAnswer, insuredAnswer, redPlatesAnswer, noCostAnswer } from './shopLook.js'
import { parseOpsSpec } from './opsQuestions.js'
import { catFromWords } from './docReader.js'
import { howtoAsk } from './saleHowto.js'
import { docHelpText } from './docHelp.js'
import { LINE_OPS } from '../../workers/lineOps.js'

const today = '2026-12-24'
describe('v1.0.2972 คำถามหน้างาน', () => {
  it('เข้าใจคำถาม และไม่แย่งคำถามเดิม', () => {
    for (const [q, k] of [['ใบขับขี่ใครหมดอายุ', 'licexp'], ['ใครซื้อประกันกับเราบ้าง', 'insured'], ['ป้ายแดงแผ่นไหนว่าง', 'redplates'], ['คันไหนยังไม่รู้ทุน', 'nocost'], ['รถคันไหนไม่มีต้นทุน', 'nocost']]) {
      expect(shopLookAsk(q), q).toEqual({ kind: k })
      expect(parseOpsSpec(q)?.kind, q).toBe(k)
      expect(LINE_OPS[k], k).toBeTruthy()
    }
    for (const q of ['ใครยังใช้ป้ายแดง', 'ป้ายแดงใครยังไม่คืน', 'ป้ายแดง ก-0041 อยู่กับใคร', 'ประกันใครใกล้หมด', 'มาลีมีใบขับขี่ไหม']) expect(shopLookAsk(q), q).toBeNull()
    expect(LINE_OPS.nocost.ownerOnly).toBe(true)
  })
  it('ใบขับขี่ / ประกัน', () => {
    const cs = [{ firstName: 'มาลี', licenseExpiry: '2026-11-01' }, { firstName: 'เอก', licenseExpiry: '2027-01-10' }, { firstName: 'วิภา', licenseExpiry: '2029-01-10' }, { firstName: 'ลบ', deleted: true, licenseExpiry: '2026-01-01' }]
    const r = licExpAnswer(cs, { today })
    expect(r.n).toBe(2); expect(r.text).toContain('⛔ หมด'); expect(r.text).not.toContain('วิภา')
    const i = insuredAnswer([{ customerName: 'มาลี', policyNo: 'P 1', expiryDate: '2027-02-01' }, { customerName: 'เก่า', expiryDate: '2026-02-01' }], [{ custName: 'มาลี', policyNo: 'P1', endDate: '2027-02-01' }, { custName: 'เอก', policyNo: 'X', endDate: '2027-03-01', status: 'cancelled' }], { today })
    expect(i.n).toBe(1)
  })
  it('ป้ายแดง: นับจากใบล่าสุดของแผ่นนั้น', () => {
    const r = redPlatesAnswer([
      { custName: 'เก่า', redPlate: 'ก-0041', whitePlate: '1กข 1', bookingDate: '2026-09-01' },
      { custName: 'ใหม่', redPlate: 'ก 0041', bookingDate: '2026-12-01' },
      { custName: 'คืนแล้ว', redPlate: 'ก-0042', whitePlate: '1กข 2', bookingDate: '2026-10-01' },
      { custName: 'ไม่มีป้าย', redPlate: '' }], { today })
    expect(r.text).toContain('2 แผ่น · อยู่กับลูกค้า 1 · น่าจะว่าง 1')
    expect(r.text).toContain('ใหม่'); expect(r.text).not.toContain('เก่า')
    expect(redPlatesAnswer([], { today }).text).toContain('สมุดคุมป้ายแดง')
  })
  it('ต้นทุน: เฉพาะคันที่ส่งมอบแล้วและยังว่าง', () => {
    const r = noCostAnswer([{ custName: 'ก', status: 'ส่งมอบแล้ว', deliveryDate: '2026-12-02' }, { custName: 'ข', status: 'ส่งมอบแล้ว', cost: 900000 }, { custName: 'ค', status: 'รอส่งมอบ' }], { today })
    expect(r.text).toContain('1 จาก 2 คัน')
  })
  it('บอกชนิดเอกสารด้วยคำพูด', () => {
    for (const [w, c] of [['รายงานบูโร', 'customer_doc'], ['เอกสารคู่สมรส', 'customer_doc'], ['โบรชัวร์', 'price_list'], ['ใบเสนอราคาประกัน', 'ins_offer'], ['ใบเสนอราคา', 'own_quote']]) expect(catFromWords(w), w).toBe(c)
  })
  it('ถามวิธีใช้โยนเอกสาร ได้คำตอบทุกข้อ', () => {
    for (const [q, k] of [['ใครเห็นเอกสารลูกค้าได้บ้าง', 'see'], ['เซลส์คนอื่นเห็นเอกสารฉันไหม', 'see'], ['ยกเลิกที่บันทึกไป', 'undo'], ['แก้ข้อมูลที่ AI อ่านผิด', 'undo'], ['โยนซ้ำเป็นไรไหม', 'dup'], ['อ่านลายมือได้ไหม', 'hand'], ['เอกสารมีรหัสผ่านทำไง', 'pass'], ['โยนในไลน์กลุ่มได้ไหม', 'group'], ['ลูกค้าส่งเอกสารเองได้ไหม', 'custsend'], ['โยนวิดีโอได้ไหม', 'media'], ['โยนเอกสารไปแล้วไปอยู่ไหน', 'where']]) {
      expect(howtoAsk(q), q).toBe(`doc:*${k}`)
      expect(docHelpText(`*${k}`).length, k).toBeGreaterThan(60)
    }
    expect(howtoAsk('โยนใบจองได้ไหม')).toBe('doc:ใบจอง')
    expect(howtoAsk('AI อ่านผิดทำไง')).toBe('doc:*bad')
    expect(howtoAsk('โยนผิดคนทำไง')).toBe('doc:*who')
    expect(howtoAsk('ลบเอกสารล่าสุด')).toBe('')
  })
})
