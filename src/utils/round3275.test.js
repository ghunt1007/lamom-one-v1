import { describe, it, expect } from 'vitest'
import { giftSpendAsk, giftSpendAnswer } from './giftSpend.js'
import { custGroupAsk, custGroupAnswer, areaOf, ageBand } from './custGroupAsk.js'
import { regFeeOf, shopRegFee } from './regFee.js'
import { quoteRecordFromLine } from './quoteLineCmd.js'
import { shopAsk } from './shopAsk.js'
import { parseOpsSpec } from './opsQuestions.js'

const B = (o, items) => ({ status: 'ส่งมอบแล้ว', cutDate: '2026-12-10', custName: 'ก', salesName: 'สมชาย', model: 'S07', sale: { items }, ...o })
describe('ของแถมที่ใช้ไป (v1.0.3275)', () => {
  it('จับคำถาม', () => {
    for (const q of ['ของแถมเดือนนี้ใช้ไปเท่าไหร่', 'มูลค่าของแถมเดือนนี้', 'เดือนที่แล้วแถมไปเท่าไหร่ของแถม', 'ของแถมรวมกี่บาท', 'ใครแถมของเยอะสุด']) expect(giftSpendAsk(q), q).toBeTruthy()
    for (const q of ['ของแถมค้างส่งมีใครบ้าง', 'ของแถม S07 มีอะไรบ้าง', 'รุ่นไหนของแถมเยอะสุด', 'ของแถมของสมชายมีอะไร']) expect(giftSpendAsk(q), q).toBeNull()
    expect(giftSpendAsk('ของแถมเดือนก่อนเท่าไหร่').prev).toBe(true)
  })
  it('นับเฉพาะรถที่ขายเดือนนั้น และบอกคันที่ยังไม่กรอก', () => {
    const l = [B({}, [{ name: 'ฟิล์ม', giftValue: 8000, cost: 3000 }, { name: 'พรม', giftValue: 2000 }]), B({ salesName: 'กมล', custName: 'ข' }, [{ name: 'ฟิล์ม', giftValue: 5000 }]), B({}, []), B({ cutDate: '2026-11-30' }, [{ name: 'x', giftValue: 9e5 }]), B({ status: 'รอรถ' }, [{ name: 'x', giftValue: 9e5 }])]
    const t = giftSpendAnswer(l, { today: '2026-12-28' }).text
    expect(t).toContain('฿15,000 (2 คัน เฉลี่ยคันละ ฿7,500)'); expect(t).toContain('ฟิล์ม 2 ชิ้น ฿13,000'); expect(t).toContain('ต้นทุนจริงที่กรอกไว้ ฿3,000 (1 จาก 3 ชิ้น)'); expect(t).toContain('อีก 1 คัน')
    expect(giftSpendAnswer(l, { today: '2026-12-28', by: true }).text).toContain('1. สมชาย ฿10,000')
    expect(giftSpendAnswer([B({}, [])], { today: '2026-12-28' }).text).toContain('ยังไม่มีใบไหนกรอกมูลค่า')
    expect(giftSpendAnswer([], { today: '2026-12-28' }).n).toBe(0)
  })
  it('ดีลที่กำไรน้อยสุด = จัดอันดับรายคัน', () => {
    for (const q of ['ดีลที่ได้กำไรน้อยสุด', 'ดีลไหนกำไรเยอะสุด']) expect(parseOpsSpec(q), q).toMatchObject({ perUnit: true })
  })
  it('กลุ่มลูกค้า: ผูก LINE · พื้นที่ · อายุ', () => {
    for (const [q, by] of [['ลูกค้าที่มีไลน์', 'line'], ['ใครผูกไลน์แล้วบ้าง', 'line'], ['ลูกค้าที่ยังไม่ผูก LINE', 'line'], ['ลูกค้าอยู่จังหวัดไหนเยอะ', 'areatop'], ['ลูกค้าส่วนใหญ่มาจากไหน', 'areatop'], ['ลูกค้าอายุเท่าไหร่ซื้อเยอะ', 'agetop']]) expect(parseOpsSpec(q), q).toMatchObject({ kind: 'custgroup', by })
    expect(custGroupAsk('ลูกค้าที่ยังไม่ผูก LINE').no).toBe(true)
    expect(custGroupAsk('ลูกค้าอยู่บางบัวทอง')).toMatchObject({ by: 'area', v: 'บางบัวทอง' })
    const c = [{ firstName: 'ก', stage: 'booking', lineUserId: 'U', address: '1 ถ.x ต.โสนลอย อ.บางบัวทอง จ.นนทบุรี', birthDate: '1990-12-29' }, { firstName: 'ข', stage: 'delivered', address: 'เขตบางเขน กรุงเทพฯ', birthDate: '2533-01-01' }, { firstName: 'ค', stage: 'booking' }, { firstName: 'ง', stage: 'lead', isLost: true }]
    expect(areaOf(c[0])).toBe('บางบัวทอง นนทบุรี'); expect(areaOf(c[1])).toBe('บางเขน กรุงเทพมหานคร')
    expect([ageBand('1990-12-29', '2026-12-28'), ageBand('2533-01-01', '2026-12-28'), ageBand('', '2026-12-28')]).toEqual(['อายุ 35–44 ปี', 'อายุ 35–44 ปี', ''])
    const a = by => custGroupAnswer(c, { by }, { today: '2026-12-28' }).text
    expect(a('line')).toContain('1 จาก 3 คน'); expect(a('agetop')).toContain('อายุ 35–44 ปี 2 คน (100%)'); expect(a('agetop')).toContain('อีก 1 คน')
    expect(a('areatop')).toContain('1. บางบัวทอง นนทบุรี 1 คน (50%)')
  })
  it('ค่าจดทะเบียนที่ร้านตั้ง ใช้กับใบเสนอราคาจาก LINE', () => {
    expect([regFeeOf(null), regFeeOf({ regFee: '' }), regFeeOf({ regFee: 0 }), regFeeOf({ regFee: 4500 })]).toEqual([2900, 2900, 0, 4500])
    expect(shopRegFee({ regFee: -1 })).toBeNull()
    const v = { brand: 'DEEPAL', model: 'S07', price: 1000000 }
    expect(quoteRecordFromLine({ v, cash: true, regFee: 0 }).finalPrice).toBe(1000000)
    expect(quoteRecordFromLine({ v, cash: true, regFee: 4500 })).toMatchObject({ regFee: 4500, finalPrice: 1004500 })
    expect(shopAsk('ตั้งค่าจดทะเบียนตรงไหน')?.hit?.key).toBe('regfee')
  })
  it('ถามแบบสั้น', () => {
    expect(custGroupAsk('ลูกค้าใช้ไลน์กี่คน')).toMatchObject({ by: 'line' })
    expect(giftSpendAsk('เดือนนี้แถมของไปเท่าไหร่')).toBeTruthy()
  })
})
