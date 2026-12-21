import { describe, it, expect, vi } from 'vitest'
import { parseDocCmd, lineDocCommand, docReadReply } from './lineDoc.js'
import { deliveryPlanCheck } from '../src/utils/docReader.js'

const bks = [{ id: 'b1', bookingNo: 'BK-1', custName: 'สมชาย ทดสอบ', status: 'รอส่งมอบ', deliveryDate: '2026-12-24', salesName: 'เอ' }, { id: 'b2', bookingNo: 'BK-2', custName: 'มานี', status: 'รอรถ', salesName: 'บี' }]
const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: 'delivery_plan', title: 'ตาราง', status: 'saved', pending: { cars: [{ custName: 'สมชาย ทดสอบ', date: '2026-12-25', time: '10:00' }, { bookingNo: 'BK-2', custName: 'มานี', date: '2026-12-26' }] } }
describe('v1.0.2738 LINE แจ้งเซลส์ส่งมอบ', () => {
  it('parse + quick button', () => {
    expect(parseDocCmd('🔔 แจ้งเซลส์ส่งมอบ AB3CD')).toEqual({ act: 'dplan', code: 'ab3cd' })
    expect(parseDocCmd('แจ้งเซลส์นัดส่งมอบ ab3cd')).toEqual({ act: 'dplan', code: 'ab3cd' })
    const r = docReadReply({ category: 'delivery_plan', title: 't', summary: '', keyPoints: [], programs: [], cars: doc.pending.cars }, { code: 'ab3cd', dplan: deliveryPlanCheck(doc.pending.cars, bks) })
    expect(r.quick.some(q => q.text === 'แจ้งเซลส์ส่งมอบ ab3cd')).toBe(true)
  })
  it('pushes each seller once', async () => {
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, o) => { calls.push([String(url), o?.method, String(o?.body || '')]); return { ok: true, json: async () => ({ name: 'x/y/1', fields: {} }) } }))
    const sent = []
    const rq = async (e, t, col) => col === 'ai_documents' ? [doc] : col === 'bookings' ? bks : []
    const deps = { runQuery: rq, decode: x => x, today: '2026-12-22', now: '2026-12-22T00:00:00Z', who: { userId: 'U1', name: 'เจ้าของ', isOwner: true }, tellSeller: async (s, text) => { sent.push([s, text]); return s === 'เอ' } }
    const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'dplan', code: 'ab3cd' }, deps)
    expect(r.text).toContain('แจ้งเซลส์แล้ว 1 คน: เอ')
    expect(r.text).toContain('ส่งไม่ถึง')
    expect(sent.find(x => x[0] === 'เอ')[1]).toContain('สมชาย ทดสอบ 25/12/2569 10:00 (เดิมในแอป 24/12/2569)')
    expect(calls.some(([u, , b]) => u.includes('/ai_documents/d1') && b.includes('dplanToldAt'))).toBe(true)
    const r2 = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'dplan', code: 'ab3cd' }, { ...deps, runQuery: async (e, t, col) => col === 'ai_documents' ? [{ ...doc, dplanToldAt: 'x' }] : [] })
    expect(r2.text).toContain('แจ้งเซลส์จากตารางนี้ไปแล้ว')
    vi.unstubAllGlobals()
  })
})
