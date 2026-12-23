import { describe, it, expect } from 'vitest'
import { howtoAsk, howtoText } from './saleHowto.js'
import { salesPhraseRewrite as R } from './salesPhrase.js'
import { parseBudgetAsk } from './budgetPick.js'
import { parseOpsSpec } from './opsQuestions.js'
import { parseLineCommand } from '../../workers/daily-report.js'
describe('v1.0.2884 คำถามขั้นตอนที่ลูกค้าถามบ่อย', () => {
  it('แยกคำถาม', () => {
    for (const [q, k] of [['ขั้นตอนการจองมีอะไรบ้าง', 'steps'], ['จองรถต้องทำยังไง', 'steps'], ['เอกสารซื้อสดใช้อะไรบ้าง', 'cashdocs'], ['ซื้อเงินสดต้องใช้เอกสารอะไรบ้าง', 'cashdocs'], ['ลูกค้าต้องเตรียมอะไรวันรับรถ', 'pickup'], ['วันรับรถต้องเอาอะไรมาบ้าง', 'pickup']]) {
      expect(howtoAsk(q), q).toBe(k); expect(parseLineCommand(q), q).toEqual({ type: 'howto', what: k }); expect(parseOpsSpec(q), q).toMatchObject({ kind: 'howto', what: k }); expect(howtoText(k)).toContain('ก๊อปส่งลูกค้า')
    }
    for (const q of ['วิภาต้องเตรียมอะไรวันรับรถ', 'เอกสารไฟแนนซ์ต้องใช้อะไรบ้าง', 'วันนี้ใครรับรถบ้าง', 'จองรถให้วิภา', 'ขั้นตอนวิภาถึงไหน']) expect(howtoAsk(q), q).toBe('')
    expect(R('วิภาต้องเตรียมอะไรวันรับรถ')).toBe('ข้อความนัดรับรถ วิภา')
  })
  it('เลือกรถตามงบ/ที่นั่ง', () => {
    expect(R('รถไม่เกินล้านมีรุ่นไหน')).toBe('แนะนำรถไม่เกิน 1 ล้าน'); expect(R('รถไม่เกิน 8 แสนมีรุ่นไหนบ้าง')).toBe('แนะนำรถไม่เกิน 8 แสน'); expect(R('รถ 7 ที่นั่งมีไหม')).toBe('แนะนำรถ 7 ที่นั่ง')
    expect(parseLineCommand('รถไม่เกินล้านมีรุ่นไหน').type).toBe('budget'); expect(parseLineCommand('รถ 7 ที่นั่งมีไหม').type).toBe('budget')
    expect(parseBudgetAsk('งวดไม่เกิน 12000 ได้รุ่นไหน')).toMatchObject({ monthly: 12000, price: 0 })
  })
  it('อื่นๆ', () => { expect(R('ขอเอกสารวิภาที่ขาด ส่งให้ลูกค้า')).toBe('วิภาขาดเอกสารอะไร'); expect(R('สรุปงานวันนี้ส่งหัวหน้า')).toBe('สรุปวันนี้') })
})
