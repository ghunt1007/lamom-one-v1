import { describe, it, expect } from 'vitest'
import { parseOpsSpec, bodyWord, bodyOfModelFn, leadModelAnswer } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { parseQuoteSpec } from './quoteQuestions.js'
import { VEHICLES } from '../data/vehicleList.js'

const ask = q => parseOpsSpec(normalizeQuery(q))

describe('v1.0.3148 คำถามงานขายรายวัน', () => {
  it('ใบเสนอราคาวันนี้กี่ใบ = นับใบที่ออกวันนี้', () => {
    expect(parseQuoteSpec('ใบเสนอราคาวันนี้กี่ใบ')).toMatchObject({ focus: 'outcome', day: true })
    expect(parseQuoteSpec('ใบเสนอราคาที่ออกวันนี้')).toMatchObject({ focus: 'outcome', day: true })
    expect(parseQuoteSpec('ใบเสนอราคาเดือนนี้กี่ใบ')).toMatchObject({ focus: 'outcome', month: true })
  })
  it('เอกสารไฟแนนซ์ที่ยังขาด = รายชื่อลูกค้าที่เอกสารยังไม่ครบ', () => {
    expect(normalizeQuery('เอกสารไฟแนนซ์ที่ยังขาด')).toBe('ลูกค้าที่ยังขาดเอกสาร')
    expect(normalizeQuery('เอกสารที่สมชายยังขาด')).toBe('สมชายยังขาดเอกสารอะไร')
  })
  it('คนที่ยังไม่อัปเดตสถานะลูกค้า = ทีมที่ยังไม่บันทึกวันนี้', () => {
    expect(ask('คนที่ยังไม่อัปเดตสถานะลูกค้า')).toMatchObject({ kind: 'calls', day: 'today', team: true })
    expect(ask('เซลส์ที่ยังไม่ได้อัพเดทลูกค้า')).toMatchObject({ kind: 'calls', team: true })
  })
  it('สนใจ SUV / เก๋ง / กระบะ = ประเภทตัวถัง', () => {
    expect(ask('ลูกค้าที่สนใจรถเก๋ง')).toMatchObject({ kind: 'leadmodel', model: 'เก๋ง' })
    expect(ask('ใครสนใจกระบะ')).toMatchObject({ kind: 'leadmodel', model: 'กระบะ' })
    expect(bodyWord('SUV')).toBe('suv')
    expect(bodyWord('S07')).toBe('')
    const f = bodyOfModelFn(VEHICLES)
    expect(f('DEEPAL S07')).toBe('suv')
    expect(f('L07')).toBe('sedan')
    const cs = [{ firstName: 'ก', stage: 'lead', interestedModel: 'DEEPAL S07', temperature: 'hot' }, { firstName: 'ข', stage: 'lead', interestedModel: 'DEEPAL L07' }]
    const r = leadModelAnswer(cs, { model: 'SUV', bodyOf: f })
    expect(r.n).toBe(1); expect(r.text).toContain('DEEPAL S07')
    expect(leadModelAnswer(cs, { model: 'เก๋ง', bodyOf: f }).text).toContain('L07')
    expect(leadModelAnswer(cs, { model: 'S07' }).n).toBe(1)
  })
})
