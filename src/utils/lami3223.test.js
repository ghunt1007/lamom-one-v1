import { describe, it, expect } from 'vitest'
import { howtoAsk, howtoText } from './saleHowto.js'
import { normalizeQuery } from './queryNormalize.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'

describe('v1.0.3223', () => {
  it('ขั้นตอนงานในร้าน ทั้ง LAMI และ LINE', () => {
    const cases = { 'ขั้นตอนถอนจอง': 'wdsteps', 'ลูกค้าอยากถอนจองต้องทำยังไง': 'wdsteps', 'พิมพ์ใบจองตรงไหน': 'bkprint', 'ใบจองพิมพ์ยังไง': 'bkprint',
      'วิธีออกใบเสนอราคา': 'mkquote', 'เช็คลิสต์ส่งมอบรถ': 'dlvcheck', 'ก่อนส่งมอบรถต้องเช็คอะไรบ้าง': 'dlvcheck', 'ยอดจัดไฟแนนซ์ต้องใช้รายได้เท่าไหร่': 'needincome' }
    for (const [q, k] of Object.entries(cases)) {
      expect(parseOpsSpec(normalizeQuery(q)), q).toEqual({ kind: 'howto', what: k })
      expect(parseLineCommand(q), q).toEqual({ type: 'howto', what: k })
      expect(howtoText(k), k).toBeTruthy()
    }
  })
  it('คำสั่งเดิมไม่โดนแย่ง', () => {
    expect(howtoAsk('วิภาถอนจอง')).toBe('')
    expect(howtoAsk('ถอนจองเดือนนี้')).toBe('')
    expect(howtoAsk('S07 ต้องมีเงินเดือนเท่าไหร่')).toBe('')
    expect(parseLineCommand('ยอดไลค์เพจ').type).not.toBe('sellerbrief')
  })
  it('อันดับสัปดาห์และวันลาคงเหลือ', () => {
    expect(parseOpsSpec(normalizeQuery('สัปดาห์นี้ใครทำยอดดีสุด'))).toEqual({ kind: 'bookday', day: 'week' })
    expect(parseOpsSpec(normalizeQuery('ฉันลาได้อีกกี่วัน'))).toEqual({ kind: 'myleave' })
  })
})
