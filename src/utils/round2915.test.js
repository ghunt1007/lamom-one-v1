// (v1.0.2915) ต่อราคา → ส่วนลดที่ต้องขอ · เปลี่ยนรุ่นย่อย · ค่าใช้จ่ายวันออกรถ · ติดบูโร
import { describe, it, expect } from 'vitest'
import { bargainOff, storyTip } from './storyTips.js'
import { wantedPrice, variantChange, variantWord } from './carWanted.js'
import { howtoAsk, howtoText } from './saleHowto.js'
import { salesAlias } from './salesPhrase.js'
import { affordLine } from './payQuestions.js'

const V = [{ brand: 'Deepal', model: 'S05', variant: 'BEV LITE', price: 799000, year: 2026, fuel: 'BEV' }, { brand: 'Deepal', model: 'S05', variant: 'BEV MAX', price: 999000, year: 2026, fuel: 'BEV' }]
describe('v1.0.2915', () => {
  it('ต่อราคา', () => {
    expect(bargainOff('ต่อราคาเหลือ 780000', 799000)).toBe(19000)
    expect(bargainOff('ขอลดเหลือ 7.8 แสน', 799000)).toBe(19000)
    expect(bargainOff('ขอลดอีก 5000', 799000)).toBe(0)
    expect(bargainOff('ต่อเหลือ 300000', 799000)).toBe(0)
    expect(bargainOff('ต่อราคาเหลือ 780000', 0)).toBe(0)
  })
  it('ราคาตั้งตามรุ่นย่อยที่สนใจ', () => {
    expect(wantedPrice({ interestedModel: 'S05', interestedVariant: 'S05 BEV MAX' }, V).price).toBe(999000)
    expect(wantedPrice({ interestedModel: 'S05' }, V).price).toBe(799000)
    expect(wantedPrice({ interestedModel: '' }, V)).toBe(null)
  })
  it('เปลี่ยนรุ่นย่อย', () => {
    const c = { interestedModel: 'S05' }
    expect(variantChange('เปลี่ยนจากตัวเริ่มต้นเป็นตัวท็อป', c, V).interestedVariant).toBe('S05 BEV MAX')
    expect(variantChange('อยากได้ตัว MAX', c, V).interestedVariant).toBe('S05 BEV MAX')
    expect(variantChange('อยากได้ตัวท็อป', {}, V)).toBe(null)
    expect(variantChange('เปลี่ยนรุ่น S05', c, V)).toBe(null)
    for (const t of ['อยากได้ของแถม', 'ตัดสินใจแล้ว', 'เปลี่ยนเป็นสีดำ']) expect(variantWord(t)).toBe('')
  })
  it('คำถามวันออกรถ/บูโร', () => {
    for (const t of ['วันออกรถต้องจ่ายอะไรบ้าง', 'ค่าใช้จ่ายวันออกรถ S05', 'ออกรถวันแรกจ่ายอะไรบ้าง']) expect(howtoAsk(t), t).toBe('dayone')
    for (const t of ['ติดบูโรออกได้ไหม', 'เคยติดบูโรออกรถได้ไหม']) expect(howtoAsk(t), t).toBe('bureau')
    expect(howtoAsk('วันรับรถต้องเตรียมอะไรบ้าง')).toBe('pickup')
    expect(howtoAsk('ติดบูโรทำไงดี')).toBe('finfail')
    expect(howtoText('dayone')).toContain('มัดจำป้ายแดง')
    expect(howtoText('bureau')).toContain('รับปากแทนไม่ได้')
  })
  it.each([['มานะออกรถจ่ายเท่าไหร่', 'มานะต้องจ่ายอีกเท่าไหร่'], ['มานะเปลี่ยนใจไปซื้อ BYD', 'มานะไปซื้อBYD'], ['รถคันใหญ่มีรุ่นไหนบ้าง', 'รุ่นไหนคันใหญ่สุด'], ['มีรถ SUV รุ่นไหนบ้าง', 'แนะนำรถ SUV']])('%s', (a, b) => expect(salesAlias(a)).toBe(b))
  it('ขั้นต่อไป', () => {
    expect(storyTip('เอาคันนี้เลย', { first: 'มานะ', model: 'S05' })).toContain('สลิปมัดจำ')
    expect(storyTip('ยังไม่ตัดสินใจ', { first: 'มานะ' })).not.toContain('ปิดเลย')
    expect(storyTip('อยากได้ของแถมเพิ่ม', { model: 'S05' })).toContain('โปร S05')
  })
  it('ดาวน์เป็นบาทไม่โชว์ทศนิยมยาว', () => expect(affordLine({ price: 1099000, downPct: 9.099181, months: 72, rate: 2.5 }, 30000)).toContain('ดาวน์ 9.1%'))
})
