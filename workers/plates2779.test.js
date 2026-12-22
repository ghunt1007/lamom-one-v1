import { describe, it, expect, vi } from 'vitest'
import { parseDocCmd, lineDocCommand, docReadReply } from './lineDoc.js'
import { plateListCheck } from '../src/utils/plateDoc.js'

const bks = [{ id: 'b1', bookingNo: 'BK-1', custName: 'สมชาย ทดสอบ', status: 'ส่งมอบแล้ว', salesName: 'เอ', phone: '0800000001' }, { id: 'b2', bookingNo: 'BK-2', custName: 'มานี', status: 'ส่งมอบแล้ว', whitePlate: '2กก 2', salesName: 'บี' }]
const cars = [{ custName: 'สมชาย ทดสอบ', bookingNo: '', vin: '', plate: '1กข 1234 กรุงเทพมหานคร', model: '' }, { custName: 'มานี', bookingNo: '', vin: '', plate: '2กก 2', model: '' }]
const run = async doc => {
  const calls = [], sent = []
  vi.stubGlobal('fetch', vi.fn(async (url, o) => { calls.push([decodeURIComponent(String(url)), String(o?.body || '')]); return { ok: true, json: async () => ({ name: 'x/y/1', fields: {} }) } }))
  const deps = { runQuery: async (e, t, col) => col === 'ai_documents' ? [doc] : col === 'bookings' ? bks : [], decode: x => x, today: '2026-12-23', now: '2026-12-23T00:00:00Z', who: { userId: 'U1', name: 'เจ้าของ', isOwner: true }, tellSeller: async (s, text) => { sent.push([s, text]); return true } }
  const r = await lineDocCommand({ FIREBASE_PROJECT_ID: 'p' }, 't', { act: 'plates', code: 'ab3cd' }, deps)
  vi.unstubAllGlobals()
  return { r, calls, sent }
}
describe('v1.0.2779 LINE ใส่ป้ายขาว', () => {
  it('ปุ่มในคำตอบ + คำสั่ง', () => {
    expect(parseDocCmd('ใส่ป้ายขาว AB3CD')).toEqual({ act: 'plates', code: 'ab3cd' })
    const r = docReadReply({ category: 'plate_list', title: 't', summary: '', keyPoints: [], programs: [], cars }, { code: 'ab3cd', plates: plateListCheck(cars, bks) })
    expect(r.quick.some(q => q.text === 'ใส่ป้ายขาว ab3cd')).toBe(true)
  })
  it('เติมเฉพาะใบที่ว่าง แจ้งเซลส์ และกันทำซ้ำ', async () => {
    const doc = { id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: 'plate_list', status: 'read', pending: { cars } }
    const { r, calls, sent } = await run(doc)
    const bk = calls.filter(([u]) => u.includes('/bookings/'))
    expect(bk).toHaveLength(1)
    expect(bk[0][0]).toContain('updateMask.fieldPaths=whitePlate')
    expect(bk[0][1]).toContain('1กข 1234')
    expect(sent[0][0]).toBe('เอ')
    expect(r.text).toContain('ใส่ป้ายขาวในใบจองแล้ว 1 ใบ')
    expect((await run({ ...doc, savedTo: { plates: [{ id: 'b1' }] } })).r.text).toContain('ไปแล้ว')
  })
  it('เล่มทะเบียนใบเดียวของรถที่ร้านขาย', async () => {
    const { calls } = await run({ id: 'd1', code: 'ab3cd', lineUserId: 'U1', category: 'trade_in', pending: { car: { own: { bookingNo: 'BK-1', custName: 'สมชาย ทดสอบ', plate: '1กข 9', whiteMissing: true } } } })
    expect(calls.filter(([u]) => u.includes('/bookings/b1'))).toHaveLength(1)
  })
})
