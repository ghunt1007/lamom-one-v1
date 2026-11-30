import { describe, it, expect } from 'vitest'
import { lineSuggestions, lineUnknownReply } from './lineSuggest.js'
import { parseLineCommand } from './daily-report.js'

describe('lineUnknownReply', () => {
  it('suggests examples near the topic', () => {
    expect(lineSuggestions('รถส่งมอบไปแล้วเท่าไร')).toContain('ปีนี้ส่งมอบไปแล้วกี่คัน')
    expect(lineSuggestions('ไฟแนนซ์เป็นไงบ้าง')).toContain('ใครรอไฟแนนซ์')
    expect(lineUnknownReply('อะไรก็ไม่รู้')).toContain('ยังไม่เข้าใจ')
  })
  it('stays quiet for thanks/ok/emoji', () => {
    for (const t of ['ขอบคุณครับ', 'โอเค', 'ok', '555', '👍', 'รับทราบครับ', '']) expect(lineUnknownReply(t)).toBeNull()
  })
  it('every suggested example is a real LINE command', () => {
    const all = new Set()
    for (const t of ['ส่งมอบ', 'ไฟแนนซ์', 'ประกัน', 'ยอด', 'ลูกค้า', 'ทดลองขับ', 'ซ่อม', 'ลา', 'รถ', 'zzz']) lineSuggestions(t).forEach(e => all.add(e))
    for (const e of all) expect(parseLineCommand(e).type, e).not.toBe('none')
  })
})

describe('LINE bridges LAMI questions to existing commands', () => {
  it('routes common LAMI questions', () => {
    expect(parseLineCommand('นัดทดลองขับพรุ่งนี้มีใครบ้าง')).toEqual({ type: 'testdrive', day: 'tomorrow' })
    expect(parseLineCommand('พรุ่งนี้มีใครลาบ้าง')).toEqual({ type: 'leave', day: 'tomorrow' })
    expect(parseLineCommand('ใครรอรถอยู่บ้าง')).toEqual({ type: 'waitcar' })
    expect(parseLineCommand('ลูกค้าที่รอคืนเงินมัดจำ')).toEqual({ type: 'refund' })
    expect(parseLineCommand('ใบจองค้างกี่ใบ')).toEqual({ type: 'sboard' })
  })
  it('gives an app link that asks LAMI', () => {
    const r = lineUnknownReply('ลูกค้ามาจากช่องทางไหนมากสุด', { appUrl: 'https://lamom-one.pages.dev/' })
    expect(r).toContain('https://lamom-one.pages.dev/?lami=' + encodeURIComponent('ลูกค้ามาจากช่องทางไหนมากสุด'))
  })
})
