import { describe, it, expect, vi } from 'vitest'
import { parseDocCmd, lineDocCommand } from './lineDoc.js'
import { catFromWords } from '../src/utils/docReader.js'

describe('v1.0.2749 LINE อ่านใหม่ CODE เป็น <ประเภท>', () => {
  it('maps words to categories', () => {
    expect(catFromWords('ใบส่งมอบ')).toBe('delivery_form')
    expect(catFromWords('ตารางนัดส่งมอบ')).toBe('delivery_plan')
    expect(catFromWords('สลิป')).toBe('payment_slip')
    expect(catFromWords('ใบเสนอร้านอื่น')).toBe('rival_quote')
    expect(catFromWords('โปรคู่แข่ง')).toBe('rival_promo')
    expect(catFromWords('แบบประเมิน')).toBe('csat_form')
    expect(catFromWords('booking_form')).toBe('booking_form')
    expect(catFromWords('อะไรก็ไม่รู้')).toBe('')
    expect(parseDocCmd('อ่านใหม่ AB3CD เป็น ใบส่งมอบ')).toEqual({ act: 'recat', code: 'ab3cd', cat: 'delivery_form', said: 'ใบส่งมอบ' })
  })
  it('re-reads with hint, deletes old record', async () => {
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, o) => {
      const u = String(url); calls.push([u, o?.method, String(o?.body || '')])
      if (u.includes('api-data.line.me')) return { ok: true, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer, headers: { get: () => 'image/jpeg' } }
      if (u.includes('generativelanguage') || u.includes('lamom-ai-proxy')) { const txt = JSON.stringify({ category: 'delivery_form', title: 'ใบส่งมอบ', summary: 's', keyPoints: [], booking: { bookingNo: 'BK-1' } }); return { ok: true, json: async () => ({ text: txt, candidates: [{ content: { parts: [{ text: txt }] } }] }) } }
      return { ok: true, json: async () => ({ name: 'x/y/new1', fields: {} }) }
    }))
    const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: 'booking_form', status: 'read', kind: 'image', fileName: 'รูปจาก LINE.jpg', hash: 'h1', lineMsgIds: ['m1'] }
    const rq = async (e, t, col, o, d, n, f, eq) => col === 'ai_documents' && eq?.[0] === 'code' ? [doc] : []
    const deps = { runQuery: rq, decode: x => x, today: '2026-12-22', now: '2026-12-22T00:00:00Z', who: { userId: 'U1', name: 'เอ', isOwner: false } }
    const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_ACCESS_TOKEN: 'x', GEMINI_API_KEY: 'k' }, 't', parseDocCmd('อ่านใหม่ ab3cd เป็น ใบส่งมอบ'), deps)
    expect(calls.some(([u, , b]) => u.includes('/ai_documents/d1') && b.includes('deleted'))).toBe(true)
    const ai = calls.find(([u]) => u.includes('generativelanguage') || u.includes('lamom-ai-proxy'))
    expect(ai?.[2] || '').toContain('delivery_form')
    expect(r.text).toContain('📦')
    vi.unstubAllGlobals()
  })
})

describe('v1.0.2751 LINE read reply ask buttons', async () => {
  const { docReadReply } = await import('./lineDoc.js')
  it('adds suggested ask quick replies with code', () => {
    const r = docReadReply({ category: 'rival_quote', title: 'ใบเสนอร้านอื่น', summary: 'x' }, { code: 'ab3cd' })
    const asks = r.quick.filter(q => q.text.startsWith('ถามเอกสาร ab3cd '))
    expect(asks.length).toBe(2)
    expect(asks.every(q => q.label.length <= 20)).toBe(true)
    expect(r.text).toContain('ร้านนี้ให้ของแถมอะไรบ้าง')
  })
  it('no buttons without code', () => {
    const r = docReadReply({ category: 'rival_quote', title: 't', summary: 'x' }, { code: '' })
    expect(r.quick.some(q => q.text.startsWith('ถามเอกสาร'))).toBe(false)
  })
})

describe('v1.0.2751 askQuick', async () => {
  const { askQuick } = await import('./lineDoc.js')
  it('skips the asked question', () => {
    const q = askQuick('rival_quote', 'ab3cd', 'ร้านนี้ให้ของแถมอะไรบ้าง')
    expect(q.map(x => x.text)).toEqual(['ถามเอกสาร ab3cd ราคาสุทธิที่ลูกค้าจ่ายจริงเท่าไร', 'ถามเอกสาร ab3cd ควรตอบลูกค้ายังไงให้ปิดได้'])
    expect(askQuick('rival_quote', '')).toEqual([])
  })
})
