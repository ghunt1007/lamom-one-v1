// (v1.0.2572) LINE "ตกลงวันรับรถ <ชื่อ>"
import { describe, it, expect, vi, afterEach } from 'vitest'
import { parseLineCommand, lineWishOk } from './daily-report.js'
import { parseWishOkCmd, deliveryWishText } from '../src/utils/bookingShare.js'

describe('wish ok command', () => {
  afterEach(() => vi.unstubAllGlobals())
  it('parses', () => {
    expect(parseWishOkCmd('ตกลงวันรับรถ วิภา')).toEqual({ q: 'วิภา' })
    expect(parseWishOkCmd('ยืนยัน วันรับรถ ของคุณวิภา')).toEqual({ q: 'วิภา' })
    expect(parseLineCommand('ตกลงวันรับรถ BK-1028')).toMatchObject({ type: 'wishok', q: 'BK-1028' })
    expect(parseWishOkCmd('วันรับรถ')).toBeNull()
  })
  it('notification tells the command', () => {
    expect(deliveryWishText({ custName: 'คุณวิภา สุขใจ', model: 'S07' }, { label: '24/12/2026 14:00' })).toContain('ตกลงวันรับรถ วิภา')
  })
  it('sets delivery date from the wish', async () => {
    const rows = [
      { id: 'b1', custName: 'วิภา สุขใจ', salesName: 'สมศรี', status: 'รอส่งมอบ', deliveryDate: '', bookingNo: 'BK-1', deliveryWish: { date: '2026-12-24', time: '14:00' } },
      { id: 'b2', custName: 'มานะ', salesName: 'อื่น', status: 'รอส่งมอบ', deliveryDate: '', deliveryWish: { date: '2026-12-25' } },
    ]
    const fs = v => typeof v === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, { stringValue: x }])) } } : { stringValue: String(v) }
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
      calls.push([String(url), init])
      if (String(url).includes(':runQuery')) return new Response(JSON.stringify(rows.map(r => ({ document: { name: 'x/bookings/' + r.id, fields: Object.fromEntries(Object.entries(r).filter(([k]) => k !== 'id').map(([k, v]) => [k, fs(v)])) } }))))
      return new Response('{}')
    }))
    const t = await lineWishOk({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { q: 'วิภา' }, 'สมศรี')
    expect(t).toContain('ใส่วันส่งมอบ วิภา สุขใจ · BK-1: 24/12/2569 14:00 แล้ว')
    const patch = calls.find(c => c[1]?.method === 'PATCH')
    expect(patch[0]).toContain('/bookings/b1?'); expect(patch[1].body).toContain('2026-12-24')
    expect(await lineWishOk({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { q: 'มานะ' }, 'สมศรี')).toContain('ไม่พบ')
  })
})
