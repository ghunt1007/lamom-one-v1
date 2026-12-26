import { describe, it, expect } from 'vitest'
import { parseOpsSpec } from './opsQuestions.js'
import { normalizeQuery } from './queryNormalize.js'
import { nextMonthOutlook, nextMonthOutlookText } from './deliveryForecast.js'
import { isFinPayQuestion } from './finPayDoc.js'
const ask = q => parseOpsSpec(normalizeQuery(q))
describe('v1.0.3209', () => {
  it('route', () => {
    expect(ask('รถส่งมอบแล้วยังไม่ได้เงินจากไฟแนนซ์')).toMatchObject({ kind: 'finpay' })
    expect(isFinPayQuestion('เงินไฟแนนซ์เข้ายัง')).toBe(true)
    expect(isFinPayQuestion('ลูกค้ายังไม่ได้เงินจองคืน')).toBe(false)
    expect(normalizeQuery('ตัดตัวเลขเดือนนี้กี่คัน')).toBe('ส่งมอบเดือนนี้กี่คันแล้ว')
    expect(ask('ทีมมีกี่คน')).toMatchObject({ kind: 'staffcount' })
    expect(ask('งานอีเว้นท์ต่อไป')).toMatchObject({ kind: 'boothshift', day: 'next' }); expect(ask('คาดการณ์เดือนหน้า')).toEqual({ kind: 'fcall' })
    expect(ask('ROI โฆษณาเดือนนี้')).toMatchObject({ kind: 'mktspend' })
    expect(ask('โฆษณาคุ้มไหม')).toMatchObject({ kind: 'mktspend' })
    expect(ask('คาดการณ์ยอดเดือนหน้า')).toEqual({ kind: 'dlvfc', next: true })
    expect(ask('เดือนหน้าน่าจะส่งมอบได้กี่คัน')).toEqual({ kind: 'dlvfc', next: true })
    expect(ask('คาดการณ์สั่งรถเดือนหน้า')).toMatchObject({ kind: 'forecast' })
    expect(ask('คาดการณ์เดือนนี้')).toMatchObject({ kind: 'fcall' })
  })
  it('next month text', () => {
    const today = '2026-12-26'
    const bookings = [
      { id: 'a', custName: 'มาลี ใจดี', model: 'S05', status: 'รอรถ', bookingDate: '2026-12-01', salesName: 'วิภา' },
      { id: 'b', custName: 'สมพร', model: 'S07', status: 'รอส่งมอบ', bookingDate: '2026-12-10', deliveryDate: '2027-01-05', salesName: 'กมล' },
      { id: 'c', custName: 'ชาติ', model: 'L07', status: 'รอไฟแนนซ์', bookingDate: '2026-12-15', salesName: 'วิภา' },
    ]
    const nx = nextMonthOutlook({ bookings, today })
    const t = nextMonthOutlookText(nx)
    expect(t).toContain('ม.ค. 2570'); expect(t).toMatch(/≈ \d+ คัน/); expect(t).toContain('สมพร')
    const v = nextMonthOutlookText(nx, { seller: 'วิภา' })
    expect(v).toContain('ของวิภา'); expect(v).not.toContain('สมพร')
    expect(nextMonthOutlookText(nextMonthOutlook({ bookings: [], today }))).toContain('ต้องได้ใบจองใหม่เพิ่ม')
    expect(nextMonthOutlookText(nx, { keep: i => i.sales === 'กมล' })).not.toContain('มาลี')
  })
})
