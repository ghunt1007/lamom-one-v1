import { describe, it, expect } from 'vitest'
import { calEventAsk, calEventsAnswer, parseOpsSpec } from './opsQuestions.js'
import { salesPhraseRewrite } from './salesPhrase.js'

describe('calendar events questions (v1.0.3240)', () => {
  it('parses periods', () => {
    expect(calEventAsk('กิจกรรมเดือนหน้า')).toEqual({ kind: 'calevents', period: 'nextmonth' })
    expect(calEventAsk('ปฏิทินสัปดาห์นี้')).toEqual({ kind: 'calevents', period: 'week' })
    expect(calEventAsk('เดือนหน้ามีงานอะไรบ้าง')).toEqual({ kind: 'calevents', period: 'nextmonth' })
    expect(calEventAsk('มีอบรมไหม')).toEqual({ kind: 'calevents', period: 'next30', only: 'training' })
    expect(calEventAsk('กิจกรรม')).toEqual({ kind: 'calevents', period: 'next30' })
    for (const q of ['กิจกรรมลูกค้ามาลี', 'ประชุมครั้งหน้าวันไหน', 'โปรเดือนหน้า']) expect(calEventAsk(q), q).toBe(null)
    expect(parseOpsSpec('กิจกรรมเดือนหน้า')?.kind).toBe('calevents')
  })
  it('lists events and holidays in range, skips customer appointments', () => {
    const ev = [
      { date: '2027-01-05', time: '10:00', type: 'event', title: 'ออกบูธเซ็นทรัล' },
      { date: '2027-01-03', type: 'training', title: 'อบรมรุ่นใหม่', assignee: 'บี' },
      { date: '2027-01-04', type: 'customer', title: 'นัดมาลี' },
      { date: '2027-02-01', type: 'meeting', title: 'ประชุมเดือน' },
      { date: '2027-01-06', type: 'activity', title: 'ลบแล้ว', deleted: true },
    ]
    const r = calEventsAnswer(ev, [{ date: '2027-01-01', name: 'วันขึ้นปีใหม่' }], { today: '2026-12-28', period: 'nextmonth' })
    expect(r.n).toBe(3)
    expect(r.text).toContain('01/01/2570 🏖 วันขึ้นปีใหม่')
    expect(r.text).toContain('03/01/2570 🎓 อบรมรุ่นใหม่ · 👤 บี')
    expect(r.text).toContain('05/01/2570 10:00 🎪 ออกบูธเซ็นทรัล')
    expect(r.text).not.toContain('นัดมาลี')
    expect(r.text.indexOf('ปีใหม่')).toBeLessThan(r.text.indexOf('อบรม'))
    const t = calEventsAnswer(ev, [], { today: '2026-12-28', period: 'next30', only: 'training' })
    expect(t.n).toBe(1)
    expect(calEventsAnswer([], [], { today: '2026-12-28', period: 'week' }).text).toContain('28/12/2569–03/01/2570')
  })
})

describe('sales phrase rewrites (v1.0.3240)', () => {
  it('deliveries, customer stage, minimum down', () => {
    expect(salesPhraseRewrite('วันนี้ใครมาส่งรถบ้าง')).toBe('ส่งมอบวันนี้')
    expect(salesPhraseRewrite('พรุ่งนี้ใครรับรถ')).toBe('ส่งมอบพรุ่งนี้')
    expect(salesPhraseRewrite('มาลีอยู่ขั้นไหนแล้ว')).toBe('สถานะมาลี')
    expect(salesPhraseRewrite('ใบจองอยู่ขั้นไหน')).not.toBe('สถานะใบจอง')
    expect(salesPhraseRewrite('ดาวน์ขั้นต่ำ S05')).toBe('S05 ดาวน์ต่ำสุดเท่าไหร่')
    expect(salesPhraseRewrite('ดาวน์ขั้นต่ำกี่เปอร์เซ็นต์')).toBe('ดาวน์ต่ำสุดกี่บาท')
  })
})
