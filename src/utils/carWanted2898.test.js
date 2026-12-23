import { describe, it, expect } from 'vitest'
import { VEHICLES as V } from '../data/vehicleList.js'
import { splitInterest, carWanted } from './carWanted.js'
import { parseFinApplyCmd } from './finDocList.js'
import { salesPhraseRewrite } from './salesPhrase.js'
import { parseLamiCommand, quotePrefill, finApplyPrefill } from './lamiCommands.js'
import { normalizeQuery } from './queryNormalize.js'
import { modelKey } from './orderNeeds.js'
describe('v1.0.2898 รุ่นย่อยที่ลูกค้าสนใจ', () => {
  it('แยกรุ่น/รุ่นย่อย', () => {
    expect(splitInterest('S05 max', V)).toEqual({ model: 'S05', variant: 'S05 BEV MAX' })
    expect(splitInterest('S07', V)).toEqual({ model: 'S07', variant: '' })
    expect(splitInterest('Jaecoo 6 4wd', V)).toEqual({ model: 'JAECOO 6 EV', variant: 'JAECOO 6 EV Long Range 4WD' })
    expect(splitInterest('อะไรก็ได้', V)).toBe(null)
    expect(modelKey({ model: splitInterest('S05 max', V).model })).toBe(modelKey({ brand: 'DEEPAL', model: 'DEEPAL S05' }))
  })
  it('แก้รุ่นที่อื่นแล้ว รุ่นย่อยเดิมไม่ค้าง', () => {
    expect(carWanted({ interestedModel: 'DEEPAL S05', interestedVariant: 'S05 BEV MAX' })).toBe('S05 BEV MAX')
    expect(carWanted({ interestedModel: 'DEEPAL S07', interestedVariant: 'S05 BEV MAX' })).toBe('DEEPAL S07')
    expect(carWanted({ interestedModel: 'S07' })).toBe('S07'); expect(carWanted(null)).toBe('')
  })
  it('ใบเสนอ/ไฟแนนซ์ใช้รุ่นย่อยที่จำไว้', () => {
    const c = { id: 'a', firstName: 'วิภา', phone: '0820000000', interestedModel: 'S05', interestedVariant: 'S05 BEV MAX' }
    expect(quotePrefill({ customer: c }).interestedModel).toBe('S05 BEV MAX')
    expect(finApplyPrefill({ customer: c, downPct: 20 }, V)).toMatchObject({ vehiclePrice: 899000, downPayment: 179800 })
    const go = t => parseLamiCommand(normalizeQuery(t), [c], '2026-12-23')[0]
    expect(go('ยื่นไฟแนนซ์ วิภา S05 plus ดาวน์ 20%')).toMatchObject({ kind: 'finapply', model: 'S05 plus', bank: '' })
    expect(go('จองให้วิภา S05 max')).toMatchObject({ kind: 'book', model: 'S05 max' })
    expect(go('วิภาเปลี่ยนใจเป็น S05 max')).toMatchObject({ kind: 'model', model: 'S05 max' })
    expect(go('วิภาจะเอา S05 max สีดำ')).toMatchObject({ kind: 'model', model: 'S05 max', color: 'ดำ' })
  })
  it('ธนาคารยังอ่านถูก', () => { expect(parseFinApplyCmd('ยื่นไฟแนนซ์ วิภา กสิกร ดาวน์ 20% 60 งวด')).toEqual({ q: 'วิภา', bank: 'กสิกร', downPct: 20, months: 60 }); expect(parseFinApplyCmd('ยื่นไฟแนนซ์ วิภา S05 max TTB')).toMatchObject({ bank: 'TTB', model: 'S05 max' }) })
  it('ทดลองขับ + ใครสนใจ', () => { expect(normalizeQuery('วิภาทดลองขับ S05 max พรุ่งนี้ 10 โมง')).toBe('นัดทดลองขับ วิภา S05 max พรุ่งนี้ 10 โมง'); expect(normalizeQuery('วันนี้ใครทดลองขับบ่าย')).toMatch(/ใคร/); expect(salesPhraseRewrite('ใครสนใจ S05 max')).toBe('ใครสนใจ S05') })
  it('จะเอา', () => { expect(String(salesPhraseRewrite('วิภาจะเอา S05 ลด 20000'))).not.toMatch(/สนใจ/) })
})
describe('v1.0.2899 เอกสาร/ลีดใหม่', () => {
  it('รุ่นย่อยแยกช่อง ไม่พบรุ่นย่อยเก็บตามเดิม', async () => {
    const { interestFields } = await import('./carWanted.js'); const { chatCustomerPatch } = await import('./docReader.js')
    expect(interestFields('DEEPAL S05 BEV MAX', V)).toEqual({ interestedModel: 'S05', interestedVariant: 'S05 BEV MAX' })
    expect(interestFields('DEEPAL S05', V)).toEqual({ interestedModel: 'DEEPAL S05' }); expect(interestFields('รถกระบะ', V)).toEqual({ interestedModel: 'รถกระบะ' })
    expect(chatCustomerPatch({ model: 'S05 max' }, {})).toMatchObject({ interestedModel: 'S05', interestedVariant: 'S05 BEV MAX' })
    expect(chatCustomerPatch({ model: 'S05 max' }, { interestedModel: 'S07' }).interestedModel).toBe(undefined)
  })
})
describe('v1.0.2900 เลือกรถถูกคัน', () => {
  it('modelMatches: ปี / Jaecoo 6 / รุ่นใหม่ก่อน', async () => {
    const { modelMatches } = await import('./salesAi.js'); const { pickVehicle } = await import('./quoteCopy.js')
    expect(modelMatches('Jaecoo 6', V, 1)[0].model).toBe('6 EV'); expect(modelMatches('S07 2024', V, 5).every(v => v.year === 2024)).toBe(true)
    expect(modelMatches('S07', V, 1)[0].year).toBe(2026); expect(pickVehicle(V, 'S07').year).toBe(2026)
    expect(modelMatches('รถอะไรก็ได้', V, 1)).toEqual([])
  })
})
