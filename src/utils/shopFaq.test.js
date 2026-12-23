import { describe, it, expect, vi, afterEach } from 'vitest'
import { faqNear, faqScore, faqMatch, parseTeach, faqOpen, isShopQuestion, isFaqListAsk, faqOpenText, FAQ_STARTERS } from './shopFaq.js'
import { lineFaq, faqKind, faqHint, clearFaqCache } from '../../workers/lineFaq.js'
import { parseLineCommand } from '../../workers/daily-report.js'

const KB = [
  { id: 'a', title: 'จองแล้วยกเลิกได้เงินคืนไหม', cat: 'faq', content: 'คืนเต็มจำนวนภายใน 7 วัน' },
  { id: 'b', title: 'S05 แถมที่ชาร์จบ้านไหม', cat: 'faq', content: 'แถม' },
  { id: 'c', title: 'รับเทิร์นรถเก่าไหม', cat: 'faq', content: 'รับทุกยี่ห้อ' },
  { id: 'd', title: 'แคมเปญ S07 ธันวาคม', cat: 'ai-doc', content: 'ลด 30,000' },
  { id: 'e', title: 'มีผ่อน 0% ไหม', cat: 'faq', content: 'หมดแล้ว', validTo: '2026-12-01' },
]
describe('คำตอบของร้าน (v1.0.2916)', () => {
  it.each([
    ['จองแล้วยกเลิกได้เงินคืนมั้ยครับ', 'a'], ['ลูกค้าถามว่าจองแล้วยกเลิกได้เงินคืนไหม', 'a'], ['ถ้าจองแล้วยกเลิก ได้เงินคืนหรือเปล่า', 'a'], ['ที่ร้านรับเทิร์นรถเก่าไหม', 'c'], ['S05 แถมที่ชาร์จบ้านไหม', 'b'],
  ])('%s', (q, id) => expect(faqMatch(KB, q)?.id).toBe(id))
  it.each(['จองแล้วเปลี่ยนสีได้ไหม', 'S07 แถมที่ชาร์จบ้านไหม', 'แถมที่ชาร์จบ้านไหม', 'รับเทิร์นรถเก่า', 'จองแล้วได้เงินคืนเมื่อไหร่', 'รถเทิร์นมีกี่คัน'])('ไม่ใช่ข้อเดียวกัน: %s', q => expect(faqMatch(KB, q)).toBe(null))
  it('หมดเขตแล้วไม่ใช้', () => { expect(faqMatch(KB, 'มีผ่อน 0% ไหม', { today: '2026-12-24' })).toBe(null); expect(faqScore('มีผ่อน 0% ไหม', 'มีผ่อน 5% ไหม')).toBe(0) })
  it('คำถามตั้งต้นไม่ชนกันเอง', () => { const all = FAQ_STARTERS.flatMap(x => x[1]); all.forEach((a, i) => all.forEach((b, j) => { if (i !== j) expect(faqScore(a, b), `${a} / ${b}`).toBeLessThan(0.78) })); expect(faqOpen([], []).length).toBe(all.length) })
  it('สอน', () => {
    expect(parseTeach('สอน: จองแล้วยกเลิกได้เงินคืนไหม = คืนใน 7 วัน')).toEqual({ q: 'จองแล้วยกเลิกได้เงินคืนไหม', a: 'คืนใน 7 วัน' })
    expect(parseTeach('ถาม: ป้ายแดงใช้ได้กี่วัน\nตอบ: 30 วัน\nต่อได้')).toEqual({ q: 'ป้ายแดงใช้ได้กี่วัน', a: '30 วัน\nต่อได้' })
    for (const t of ['สอน: ป้ายแดงใช้ได้กี่วัน = <คำตอบ>', 'สอนงานน้องใหม่', 'มานะถามราคา', 'วิภาถาม: S05 เท่าไหร่']) expect(parseTeach(t), t).toBe(null)
  })
  it('รายการที่ยังไม่มีคำตอบ', () => {
    const open = faqOpen(KB, [{ q: 'จองออนไลน์ได้ไหม' }, { q: 'ใครยังไม่ส่งเอกสาร' }, { q: 'จองแล้วยกเลิกได้เงินคืนไหม' }, { q: 'มานะโทรหรือยังไหม' }], { names: ['มานะ'] })
    expect(open[0]).toMatchObject({ q: 'จองออนไลน์ได้ไหม', asked: true })
    expect(open.filter(o => o.asked)).toHaveLength(1)
    expect(open.some(o => o.q === 'รับเทิร์นรถเก่าไหม')).toBe(false)
    expect(isFaqListAsk('คำถามที่ยังไม่มีคำตอบ')).toBe(true)
    expect(faqOpenText([])).toContain('ครบแล้ว')
    for (const t of ['วันนี้ส่งมอบกี่คัน', 'ใครรอรถ', 'ยอดเดือนนี้เท่าไหร่']) expect(isShopQuestion(t), t).toBe(false)
  })
  it('ใช้ร่างข้อความ', () => {
    expect(faqNear(KB, 'ลูกค้าถามว่ารับเทิร์นรถเก่าไหม ตอบยังไงดี').map(x => x.a)).toEqual(['รับทุกยี่ห้อ'])
    expect(faqNear(KB, 'มานะบอกว่าแพงไป ตอบยังไงดี')).toEqual([])
  })
  it('คำสั่งเดิมไม่ถูกแย่ง', () => { for (const t of ['สอน: ก ข ค ง = จ', 'คำถามที่ยังไม่มีคำตอบ']) expect(parseLineCommand(t).type).toBe('none') })
})

describe('LINE คำตอบของร้าน', () => {
  afterEach(() => { vi.unstubAllGlobals(); clearFaqCache() })
  const env = { FIREBASE_PROJECT_ID: 'p' }, runQuery = async () => KB
  const stub = () => { const w = []; vi.stubGlobal('fetch', async (u, o = {}) => { if (o.method && /firestore/.test(u)) w.push([o.method, u, o.body]); return { ok: true, status: 200, json: async () => ({ name: 'x/kb/new1' }) } }); return w }
  it('ตอบตามที่ร้านสอน', async () => {
    stub()
    expect(await lineFaq(env, 't', 'รับเทิร์นรถเก่าไหมครับ', { name: 'วิภา', runQuery })).toContain('รับทุกยี่ห้อ')
    expect(await lineFaq(env, 't', 'จองออนไลน์ได้ไหม', { name: 'วิภา', runQuery })).toBe('')
    expect(await lineFaq(env, 't', 'รับเทิร์นรถเก่าไหม', { runQuery })).toBe('') // คนนอกทีมไม่ได้คำตอบ
  })
  it('เจ้าของสอน / แก้ · เซลส์สอนไม่ได้', async () => {
    const w = stub()
    expect(await lineFaq(env, 't', 'สอน: ป้ายแดงใช้ได้กี่วัน = 30 วัน', { isOwner: true, runQuery })).toContain('จำแล้ว: ป้ายแดงใช้ได้กี่วัน')
    expect(w.some(([m, u, b]) => m === 'POST' && u.endsWith('/kb_articles') && b.includes('30 วัน'))).toBe(true)
    expect(await lineFaq(env, 't', 'สอน: รับเทิร์นรถเก่าไหม = รับเฉพาะปี 2015 ขึ้นไป', { isOwner: true, runQuery })).toContain('เดิม: รับทุกยี่ห้อ')
    expect(w.some(([m, u]) => m === 'PATCH' && u.includes('/kb_articles/c?'))).toBe(true)
    const n = w.length
    expect(await lineFaq(env, 't', 'สอน: ป้ายแดงใช้ได้กี่วัน = 30 วัน', { name: 'วิภา', runQuery })).toContain('ให้เจ้าของ')
    expect(w.length).toBe(n)
  })
  it('คำใบ้ท้ายคำตอบ', () => {
    expect(faqHint('จองออนไลน์ได้ไหม', true)).toContain('สอน: จองออนไลน์ได้ไหม = <คำตอบ>')
    expect(faqHint('จองออนไลน์ได้ไหม', false)).toContain('ให้เจ้าของ')
    expect(faqHint('ใครรอรถ', true)).toBe('')
    expect(faqKind('มานะจองแล้ว')).toBe('')
  })
})
