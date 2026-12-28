import { describe, it, expect } from 'vitest'
import { careSignals } from './careSignals.js'
const T = '2026-12-28'
const sold = [
  { customerName: 'เอ', customerId: 'c1', phone: '081-111-1111', soldDate: '2026-06-01', salePrice: 1000000, salesName: 'กมล' },
  { customerName: 'บี', phone: '0822222222', soldDate: '2025-01-10', salePrice: 900000, salesName: 'สมชาย' },
  { customerName: 'ซี', phone: '0833333333', soldDate: '2026-12-01', salePrice: 800000 },
]
const keys = (l, n) => l.find(x => x.name === n).signals.map(s => s.key)
describe('ลูกค้าเก่าที่ควรดูแล', () => {
  it('ซื้อรถมานานไม่ใช่สัญญาณ ถ้าอ่านงานศูนย์ไม่ได้ และคนเพิ่งซื้อไม่มีสัญญาณ', () => {
    expect(careSignals({ sold, jobs: null }, T).flatMap(b => b.signals)).toEqual([])
    const l = careSignals({ sold, jobs: [] }, T); expect(keys(l, 'บี')).toEqual(['away']); expect(keys(l, 'ซี')).toEqual([]); expect(l[0].name).toBe('บี'); expect(l[0].seller).toBe('สมชาย')
  })
  it('เรื่องไม่พอใจมาก่อน จับคู่ด้วยเบอร์', () => {
    const l = careSignals({ sold, jobs: [], complaints: [{ phone: '+66811111111', subject: 'แอร์', status: 'open' }, { phone: '0833333333', status: 'closed' }], csat: [{ phone: '0833333333', csat: 2, date: '2026-12-20' }, { phone: '0822222222', csat: 1, date: '2026-01-01' }] }, T)
    expect(l[0].call).toBe(true); expect(keys(l, 'เอ')).toEqual(['complaint']); expect(keys(l, 'ซี')).toEqual(['lowscore']); expect(keys(l, 'บี')).toEqual(['away'])
  })
  it('มีนัดศูนย์แล้ว หรือเข้าศูนย์หลังวันครบกำหนด ไม่เตือนซ้ำ', () => {
    const rem = [{ phone: '0811111111', dueDate: '2026-12-01' }]
    expect(keys(careSignals({ sold, jobs: [], reminders: rem }, T), 'เอ')).toEqual(['service'])
    expect(keys(careSignals({ sold, jobs: [{ phone: '0811111111', createdAt: '2026-12-10' }], reminders: rem }, T), 'เอ')).toEqual([])
    expect(keys(careSignals({ sold, jobs: [], reminders: rem, appts: [{ phone: '0811111111', date: '2027-01-05', status: 'scheduled' }] }, T), 'เอ')).toEqual([])
  })
  it('ประกันดูกรมธรรม์ที่หมดช้าสุด (ต่อแล้วไม่เตือน)', () => {
    const p = (e, x = {}) => ({ phone: '0811111111', expiryDate: e, ...x })
    expect(keys(careSignals({ sold, jobs: [], policies: [p('2027-01-10')] }, T), 'เอ')).toEqual(['insurance'])
    expect(keys(careSignals({ sold, jobs: [], policies: [p('2026-12-10'), p('2027-12-10')] }, T), 'เอ')).toEqual([])
  })
  it('รายการที่มีเบอร์ของคนอื่นไม่ไปจับชื่อซ้ำ', () => {
    expect(keys(careSignals({ sold, jobs: [], complaints: [{ custName: 'เอ', phone: '0899999999' }] }, T), 'เอ')).toEqual([])
    expect(keys(careSignals({ sold, jobs: [], complaints: [{ custName: 'คุณเอ' }] }, T), 'เอ')).toEqual(['complaint'])
  })
})
import { careText } from './careSignals.js'
import { shopAsk } from './shopAsk.js'
import { techFacts, techText } from './techFacts.js'
describe('LAMI ลูกค้าเก่าและช่าง', () => {
  it('เข้าใจคำถาม และไม่แย่งคำถามอื่น', () => {
    for (const q of ['ลูกค้าเก่าคนไหนควรดูแล', 'ลูกค้าคนไหนเสี่ยงหาย', 'ลูกค้ากำลังจะหายมีใครบ้าง']) expect(shopAsk(q), q).toEqual({ kind: 'care' })
    expect(shopAsk('ลูกค้าเก่าคนไหนไม่ได้เข้าศูนย์นาน')).toMatchObject({ kind: 'care', only: 'away' })
    expect(shopAsk('ผลงานช่างเดือนก่อน')).toEqual({ kind: 'tech', prev: true }); expect(shopAsk('รถกลับมาซ่อมซ้ำมีกี่คัน')).toMatchObject({ kind: 'tech', back: true })
    for (const q of ['ใบจองไหนเสี่ยงถอน', 'ลูกค้าใหม่วันนี้กี่คน', 'ลูกค้าที่ควรโทรวันนี้', 'ช่างคนไหนว่าง', 'งานซ่อมค้างกี่คัน']) expect(shopAsk(q), q).toBe(null)
  })
  it('ข้อความตอบ', () => {
    const l = careSignals({ sold, jobs: [], complaints: [{ phone: '0811111111', subject: 'แอร์' }] }, T), t = careText(l)
    expect(t).toMatch(/ควรดูแล 2 คน[^]*ควรโทรก่อน 1 คน\n• เอ[^]*แอร์[^]*• บี/); expect(careText(l, { only: 'noshow' })).toContain('👍'); expect(careText([])).toContain('ยังไม่มี')
    const j = [{ id: '1', status: 'done', techName: 'เอก', plate: 'กก1', createdAt: '2026-12-01', doneAt: '2026-12-02', labor: 1000 }, { id: '2', status: 'inprogress', plate: 'กก1', createdAt: '2026-12-09', desc: 'แอร์ไม่เย็น' }]
    const f = techFacts(j, [], '2026-12'); expect(techText(f, 'เดือนนี้')).toContain('1. เอก — ปิด 1 งาน · ค่าแรง ฿1,000 · เฉลี่ย 1 วัน · 🔁 กลับมา 1'); expect(techText(f, 'เดือนนี้', { back: true })).toContain('แอร์ไม่เย็น')
  })
})
