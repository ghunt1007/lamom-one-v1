import { describe, it, expect } from 'vitest'
import { normalizeQuery } from './queryNormalize.js'
import { mentionedCustomers } from './aiActions.js'
import { parseLamiCommand } from './lamiCommands.js'
import { maybeCarPick, parseCarPick } from './carPick.js'
const cs = [{ id: '1', firstName: 'วิภา', lastName: 'ก', phone: '0811111111' }, { id: '2', firstName: 'แนน', phone: '0811111112' }, { id: '3', firstName: 'เอก', phone: '0811111113' }, { id: '4', firstName: 'พร', phone: '0811111114' }]
const T = '2026-12-23'
describe('LAMI เข้าใจประโยคเดียวกับ LINE (v1.0.2872)', () => {
  it('แปลงประโยค', () => {
    expect(normalizeQuery('วิภาขอดาวน์ 25%')).toBe('ผ่อน วิภา ดาวน์ 25%')
    expect(normalizeQuery('ขอเบอร์วิภา')).toBe('วิภาถึงไหนแล้ว'); expect(normalizeQuery('หา นิด')).toBe('นิดถึงไหนแล้ว')
    expect(normalizeQuery('ขอเบอร์ไฟแนนซ์กสิกร')).toBe('ขอเบอร์ไฟแนนซ์กสิกร')
    expect(normalizeQuery('ลูกค้า walk in ชื่อกบ 0891112225 ดู S07')).toMatch(/^ลูกค้าใหม่ กบ 0891112225/)
    expect(normalizeQuery('ลูกค้าใหม่เดือนนี้กี่คน')).toBe('ลูกค้าใหม่เดือนนี้กี่คน')
  })
  it('ชื่อเล่นที่ซ่อนในคำทั่วไป ไม่นับว่าเอ่ยชื่อ', () => {
    for (const q of ['ใครรอผลไฟแนนซ์', 'ขาดเอกสารอะไร', 'พรุ่งนี้มีนัดใครบ้าง', 'คะแนนเดือนนี้']) expect(mentionedCustomers(q, cs)).toEqual([])
    expect(mentionedCustomers('แนนรอผลไฟแนนซ์', cs).map(c => c.id)).toEqual(['2'])
  })
  it('เล่าเรื่องลูกค้า = เสนอจดโน้ต', () => {
    expect(parseLamiCommand('วิภาจ่ายมัดจำแล้ว', cs, T)).toMatchObject([{ kind: 'note', story: true, text: 'จ่ายมัดจำแล้ว', customer: { id: '1' } }])
    expect(parseLamiCommand('วิภาจ่ายมัดจำแล้ว', [...cs, { id: '9', firstName: 'วิภา', lastName: 'ข' }], T)).toEqual([])
    expect(parseLamiCommand('วิภามากับใคร', cs, T)).toEqual([])
  })
  it('เบอร์โทรไม่ใช่งบซื้อรถ', () => { const q = 'แนะนำเพื่อน 0891112222'; expect(maybeCarPick(q) && parseCarPick(q)?.max).toBeFalsy() })
})
