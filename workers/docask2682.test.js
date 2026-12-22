import { describe, it, expect } from 'vitest'
import { parseDocAsk, lineDocAsk, lineDocAskContext, docReadReply } from './lineDoc.js'

describe('v1.0.2682 LINE ถามเอกสาร', () => {
  it('parse', () => {
    expect(parseDocAsk('ถามเอกสาร ผ่อน 72 งวดเท่าไร')).toEqual({ code: '', q: 'ผ่อน 72 งวดเท่าไร' })
    expect(parseDocAsk('ถามเอกสาร ab3cd โปรหมดวันไหน')).toEqual({ code: 'ab3cd', q: 'โปรหมดวันไหน' })
    expect(parseDocAsk('ถามไฟล์ล่าสุด ดาวน์เท่าไร').q).toBe('ดาวน์เท่าไร')
    expect(parseDocAsk('ถามเอกสาร')).toBeNull()
    expect(parseDocAsk('ถามลูกค้า สมชาย')).toBeNull()
  })
  it('context ใส่ข้อมูลไฟแนนซ์ + ปิดเลขบัตร', () => {
    const t = lineDocAskContext({ title: 'ตารางดอกเบี้ย', summary: 'บัตร 1234567890123', pending: { finance: { rate: 1.99 } } })
    expect(t).toContain('ตารางดอกเบี้ย'); expect(t).toContain('1.99'); expect(t).not.toContain('1234567890123')
  })
  const docs = [
    { id: 'a', code: 'zzzzz', title: 'ของคนอื่น', lineUserId: 'U2', createdAt: '2026-12-22T01:00:00Z' },
    { id: 'b', code: 'ab3cd', title: 'โปรธันวา', summary: 'ดาวน์ 0%', lineUserId: 'U1', createdAt: '2026-12-21T01:00:00Z' },
  ]
  const deps = (who, seen) => ({ runQuery: async () => docs, today: '2026-12-22', who, askAi: async (env, body) => { seen.push(body.contents[0].parts.map(p => p.text).join('|')); return '{"answer":"ดาวน์ 0% ถึง 31/12/2026"}' } })
  it('เซลส์ได้เอกสารล่าสุดของตัวเอง', async () => {
    const seen = []
    const r = await lineDocAsk({}, 't', { code: '', q: 'ดาวน์เท่าไร' }, deps({ userId: 'U1', name: 'เอ', isOwner: false }, seen))
    expect(r.text).toContain('โปรธันวา'); expect(r.text).toContain('ดาวน์ 0% ถึง 31/12/2026'); expect(seen[0]).toContain('ดาวน์ 0%')
  })
  it('รหัสของคนอื่น → ล็อก', async () => {
    const r = await lineDocAsk({}, 't', { code: 'zzzzz', q: 'x?' }, deps({ userId: 'U1', name: 'เอ', isOwner: false }, []))
    expect(r.text).toContain('🔒')
  })
  it('เจ้าของได้ล่าสุดของทั้งร้าน', async () => {
    const r = await lineDocAsk({}, 't', { code: '', q: 'x?' }, deps({ userId: 'U0', name: 'เจ้าของ', isOwner: true }, []))
    expect(r.text).toContain('ของคนอื่น')
  })
  it('ผลอ่านมีคำแนะนำถามเพิ่ม', () => {
    const r = docReadReply({ category: 'knowledge', title: 't', summary: 's', keyPoints: [], programs: [], memory: 'm' }, { code: 'ab3cd' })
    expect(r.text).toContain('ถามเอกสาร')
  })
})

describe('v1.0.2687 LINE โปรคู่แข่ง', () => {
  it('บอกว่าเป็นโปรคู่แข่ง + ไม่มีแคมเปญให้บันทึก', async () => {
    const { rivalPromoFix } = await import('../src/utils/docReader.js')
    const res = rivalPromoFix({ category: 'campaign', title: 'MG ลด', brand: 'MG', summary: 's', keyPoints: [], memory: 'm', programs: [{ type: 'brand', brand: 'MG' }] }, ['DEEPAL'])
    const r = docReadReply(res, { code: 'ab3cd' })
    expect(r.text).toContain('📢 ยี่ห้อ MG'); expect(r.text).not.toContain('พบแคมเปญ'); expect(r.text).toContain('LAMI จำ')
  })
})

describe('v1.0.2691 LINE ใบจองกระดาษ', () => {
  it('แสดงจุดที่ไม่ตรง', async () => {
    const { bookingFormCheck } = await import('../src/utils/docReader.js')
    const res = { category: 'booking_form', title: 'ใบจอง', summary: 's', keyPoints: [], programs: [], booking: { bookingNo: 'BK-1', price: 1000000 }, customer: { name: 'วิภา' } }
    const bk = bookingFormCheck(res.booking, null, [{ id: 'b', bookingNo: 'BK-1', price: 1099000 }])
    const r = docReadReply(res, { code: 'ab3cd', bk })
    expect(r.text).toContain('ไม่ตรงกับใบจอง BK-1'); expect(r.text).toContain('ราคารถ: กระดาษ 1,000,000 / ในแอป 1,099,000')
  })
})

describe('v1.0.2697 LINE ถามเอกสาร จากไฟล์จริง', () => {
  it('ดาวน์โหลดได้ → ส่งไฟล์ให้ AI · ไม่ได้ → ตอบจากสรุป', async () => {
    const { vi } = await import('vitest')
    const docs = [{ id: 'b', code: 'ab3cd', title: 'โปรธันวา', summary: 'ดาวน์ 0%', lineUserId: 'U1', kind: 'image', fileName: 'รูปจาก LINE.jpg', lineMsgIds: ['m1'], createdAt: '2026-12-21T01:00:00Z' }]
    const seen = []
    const deps = { runQuery: async () => docs, today: '2026-12-22', who: { userId: 'U1', name: 'เอ', isOwner: false }, askAi: async (env, body) => { seen.push(body.contents[0].parts); return '{"answer":"ok"}' } }
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, headers: { get: () => 'image/jpeg' }, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer })))
    let r = await lineDocAsk({ LINE_CHANNEL_ACCESS_TOKEN: 't' }, 't', { code: '', q: 'x?' }, deps)
    expect(seen[0][0].inlineData.mimeType).toBe('image/jpeg'); expect(r.text).not.toContain('ตอบจากสรุป')
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })))
    r = await lineDocAsk({ LINE_CHANNEL_ACCESS_TOKEN: 't' }, 't', { code: '', q: 'x?' }, deps)
    expect(seen[1][0].text).toContain('ดาวน์ 0%'); expect(r.text).toContain('ตอบจากสรุป')
    vi.unstubAllGlobals()
  })
})
