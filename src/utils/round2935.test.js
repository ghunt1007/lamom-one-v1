import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { custAsk } from './custAsk.js'
import { storyTip } from './storyTips.js'
import { faqUnanswered, faqUnansweredText, FAQ_STARTERS } from './shopFaq.js'
import { parseQuoteCreate } from './quoteLineCmd.js'
import { parseLamiCommand, quotePrefill } from './lamiCommands.js'
import { leaveNotice } from './leaveNotice.js'

describe('v1.0.2935', () => {
  it('คำที่เซลส์พิมพ์จริง', () => {
    expect(normalizeQuery('สเปก S07')).toBe('สเปค S07')
    expect(normalizeQuery('ส่งสเปก S07 ให้มานะ')).toBe('สเปค S07')
    expect(normalizeQuery('มานะถามว่าผ่อน 84 งวดได้ไหม')).toBe('มานะผ่อน 84 งวด')
    expect(normalizeQuery('วันนี้ฉันควรโฟกัสใคร')).toBe('วันนี้โทรใครดี')
    expect(normalizeQuery('มานะอยู่ไหน บ้านอยู่จังหวัดอะไร')).toBe('ที่อยู่มานะ')
  })
  it('ถามเรื่องเดียวของลูกค้า', () => {
    expect(custAsk('มานะได้โปรอะไร')).toEqual({ who: 'มานะ', topic: 'gift' })
    expect(custAsk('มานะได้รถสีอะไร')).toEqual({ who: 'มานะ', topic: 'car' })
  })
  it('เรื่องเล่า → ขั้นต่อไป', () => {
    expect(storyTip('ขอผ่อนไม่เกิน 12,000', { first: 'มานะ' })).toContain('ผ่อนเดือนละ 12000 ซื้อรุ่นไหนได้')
    expect(storyTip('เงินดาวน์ไม่พอ', { first: 'มานะ' })).toContain('ดาวน์ 10%')
    expect(storyTip('เปลี่ยนชื่อผู้ซื้อเป็นชื่อภรรยา', { first: 'มานะ' })).toContain('บัตรประชาชนของชื่อใหม่')
  })
  it('คำถามเงื่อนไขร้านที่ยังไม่มีคำตอบ → บอกตรงๆ', () => {
    expect(faqUnanswered('เงินจองขั้นต่ำเท่าไหร่ครับ')).toBe('เงินจองขั้นต่ำเท่าไหร่')
    expect(faqUnanswered(normalizeQuery('จองรถ S07 ต้องวางเท่าไหร่'))).toBe('เงินจองขั้นต่ำเท่าไหร่')
    for (const q of ['จองแล้วรอรถกี่วัน', 'มีผ่อน 0% ไหม', 'วันนี้มีนัดกี่คน', 'S07 ราคาเท่าไหร่']) expect(faqUnanswered(q), q).toBe('')
    expect(faqUnansweredText('ฟรีดาวน์มีไหม', true)).toContain('สอน: ฟรีดาวน์มีไหม = '); expect(FAQ_STARTERS.flatMap(x => x[1]).filter(q => faqUnanswered(q)).length).toBeGreaterThan(20)
  })
  it('ใบเสนอลูกค้าใหม่ที่บอกเบอร์มา', () => {
    expect(parseQuoteCreate('ทำใบเสนอ S07 ให้สมปอง 0891112222 ดาวน์ 20%')).toMatchObject({ words: 'สมปอง 0891112222 S07', downPct: 20 })
    const [c] = parseLamiCommand('ทำใบเสนอ S07 ให้สมปอง 0891112222', [{ id: 'x', firstName: 'มานะ', phone: '0800000001' }], '2026-12-24')
    expect(c.kind).toBe('quote'); expect(quotePrefill(c)).toMatchObject({ customerId: '', customerName: 'สมปอง', phone: '0891112222', interestedModel: 'S07' })
  })
  it('ใบลาแสดงวันที่ พ.ศ.', () => expect(leaveNotice({ type: 'personal', from: '2026-12-25', to: '2026-12-25', staff: 'ก' }).title).toContain('25/12/2569'))
})
