import { describe, it, expect } from 'vitest'
import { salesPhraseRewrite as R } from './salesPhrase.js'
import { custAsk, custAskLine } from './custAsk.js'
import { normalizeQuery } from './queryNormalize.js'
import { parseLineCommand } from '../../workers/daily-report.js'
describe('v1.0.2888 รถเทิร์น ส่งมอบ ข้อมูลลูกค้า', () => {
  it('เขียนใหม่', () => {
    for (const [q, r] of [['รถเก่าวิภาตีได้ 250000', 'ตีราคารถเทิร์นวิภา 250000'], ['ตีรถเก่าวิภา 2.5 แสน', 'ตีราคารถเทิร์นวิภา 2.5 แสน'], ['นัดส่งมอบวิภา 28 ธ.ค. 10 โมง', 'วิภาจะรับรถ 28 ธ.ค. 10 โมง'], ['ประกันวิภาทำที่ไหน', 'วิภาทำประกันอะไร'], ['ของแต่งของวิภา', 'วิภาได้ของแถมอะไร'],
      ['วิภาเป็นลูกค้าเก่าไหม', 'หา วิภา'], ['วิภามีเบอร์สำรองไหม', 'หา วิภา'], ['ใครเป็นคนดูแลวิภา', 'วิภาถึงไหนแล้ว'], ['เซลส์คนไหนปิดเยอะสุดปีนี้', 'ยอดปีนี้ใครขายมากสุด'], ['ลูกค้าสนใจ S07 มีกี่คน', 'ใครสนใจ S07']]) expect(R(q), q).toBe(r)
    for (const q of ['นัดส่งมอบวันนี้มีใครบ้าง', 'ใครดูแลลูกค้าเยอะสุด', 'รถเก่าตีได้เท่าไหร่']) expect(R(q), q).toBeNull()
    expect(normalizeQuery('วิภาเป็นลูกค้าเก่าไหม')).toBe('ข้อมูลวิภา'); expect(parseLineCommand('วิภาเป็นลูกค้าเก่าไหม')).toMatchObject({ type: 'find', q: 'วิภา' })
  })
  it('จองมากี่วัน', () => {
    expect(custAsk('วิภาจองมากี่วันแล้ว')).toEqual({ who: 'วิภา', topic: 'delivery' }); expect(custAsk('วิภารอรถมากี่วันแล้ว')).toEqual({ who: 'วิภา', topic: 'delivery' })
    expect(custAskLine('delivery', { b: { status: 'รอผลไฟแนนซ์', bookingDate: '2026-12-01' }, today: '2026-12-23' })).toContain('จองมา 22 วัน')
  })
})
