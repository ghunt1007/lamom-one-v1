// (v1.0.2968) ปุ่มถามต่อหลังบันทึกเอกสารใน LINE · ลีดที่ยังไม่ได้โทร
import { describe, it, expect, vi, afterEach } from 'vitest'
import { docNextAsk } from './docNextAsk.js'
import { DOC_CATEGORIES, parseDocReply, docPending } from './docReader.js'
import { lineDocCommand } from '../../workers/lineDoc.js'
import { parseLineCommand } from '../../workers/daily-report.js'

afterEach(() => vi.unstubAllGlobals())
describe('v1.0.2968', () => {
  it('ทุกปุ่มสั้นพอสำหรับ LINE และถามแล้วระบบเข้าใจ', () => {
    for (const k of Object.keys(DOC_CATEGORIES)) {
      const a = docNextAsk(k, 'มาลี')
      if (['rival_promo', 'shop_faq'].includes(k)) continue // โปรคู่แข่งตอบในทางของเอกสาร (lineDoc) · คำถามที่ยังไม่มีคำตอบ ตอบใน lineFaq
      expect([...a.label].length, k).toBeLessThanOrEqual(20)
      expect(parseLineCommand(a.text).type, a.text).not.toBe('none')
    }
    expect(docNextAsk('customer_doc')).toBe(null)
    expect(docNextAsk('customer_doc', 'John')).toBe(null)
  })
  it('บันทึกโปรใน LINE → มีปุ่ม "ควรแจ้งโปรใคร"', async () => {
    const res = parseDocReply(JSON.stringify({ category: 'campaign', title: 'โปร S07', summary: 'ลด 50,000', campaign: { models: ['S07'], validTo: '2027-01-31' } }))
    const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', status: 'read', category: res.category, title: res.title, summary: 's', pending: docPending(res) }
    vi.stubGlobal('fetch', async (u, o) => ({ ok: !!o?.method, status: 200, json: async () => ({ name: 'x/y/n1' }) }))
    const deps = { runQuery: async (e, t, col) => ({ ai_documents: [doc] })[col] || [], catalog: async () => [], decode: x => x, today: '2026-12-24', now: '2026-12-24T03:00:00Z', who: { userId: 'U1', name: 'เจ้าของ', isOwner: true }, tellSeller: async () => true, tellOwner: async () => true }
    const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'save', code: 'ab3cd', pick: 0 }, deps)
    expect(r.quick.map(q => q.text)).toContain('โปรใหม่โทรหาใคร')
  })
  it('ลีดที่ยังไม่ได้โทร พูดได้หลายแบบ', () => {
    for (const t of ['ลีดที่ยังไม่ได้โทร', 'ลีดใหม่ยังไม่โทร', 'ใครยังไม่ได้ติดต่อ']) expect(parseLineCommand(t), t).toMatchObject({ type: 'ops', kind: 'newcust' })
    expect(parseLineCommand('คะแนนลูกค้าต่ำมีใครบ้าง')).toMatchObject({ kind: 'csat' })
  })
})

describe('ประโยคเซลส์', () => {
  it('แปลงเป็นคำสั่งที่ถูก', async () => {
    const { salesAlias } = await import('./salesPhrase.js'), { askedQuestion } = await import('./askedBy.js')
    expect(salesAlias('มาลีขอส่วนลดเพิ่ม 10000')).toBe('มาลีขอส่วนลด 10000')
    expect(salesAlias('มาลีให้โทรหลังปีใหม่')).toBe('นัดโทรมาลีหลังปีใหม่')
    expect(salesAlias('มาลีรีวิวให้แล้ว')).toBe('จด มาลี รีวิวให้แล้ว')
    expect(salesAlias('ลูกค้ารีวิวให้แล้ว')).not.toBe('จด ลูกค้า รีวิวให้แล้ว')
    expect(askedQuestion('รถถึงไหนแล้ว', { name: 'มาลี', model: 'DEEPAL S07' })).toBe('มาลีถึงไหนแล้ว')
  })
})

describe('ขับไปต่างจังหวัด', () => {
  it('คิดจำนวนครั้งที่แวะชาร์จ · ไม่นับรุ่นย่อยที่มีเครื่องยนต์ · รถมีเครื่องยนต์ไม่ต้องรอชาร์จ', async () => {
    const { parseModelSpec, modelAnswer } = await import('./modelQuestions.js')
    const V = [{ brand: 'DEEPAL', model: 'S05', variant: 'BEV', price: 800000, fuel: 'BEV', range: 450 }, { brand: 'DEEPAL', model: 'S05', variant: 'REEV', price: 900000, fuel: 'REEV', range: 170 }, { brand: 'X', model: 'Z9', variant: 'A', price: 900000, fuel: 'PHEV', range: 100 }]
    const ask = q => modelAnswer(parseModelSpec(q, V), V).text
    expect(ask('S05 ไปหัวหินต้องชาร์จไหม')).toMatch(/ไม่ต้องแวะชาร์จ/)
    expect(ask('S05 ไปเชียงใหม่ชาร์จกี่ครั้ง')).toMatch(/แวะชาร์จราว 3 ครั้ง/)
    expect(ask('Z9 ไปเชียงใหม่ชาร์จกี่ครั้ง')).toMatch(/มีเครื่องยนต์/)
  })
})
