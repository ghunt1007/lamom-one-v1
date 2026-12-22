// (v1.0.2594) LINE "ข้อความนัดรับรถ <ชื่อ>"
import { describe, it, expect, vi, afterEach } from 'vitest'
import { parseLineCommand, lineDeliveryMsg } from './daily-report.js'
import { parseDeliveryMsgCmd } from '../src/utils/bookingShare.js'

const fsDoc = (id, f) => ({ document: { name: `p/bookings/${id}`, fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }])) } })
afterEach(() => vi.unstubAllGlobals())

describe('delivery message command (v1.0.2594)', () => {
  it('parses', () => {
    expect(parseDeliveryMsgCmd('ข้อความนัดรับรถ วิภา')).toEqual({ q: 'วิภา' })
    expect(parseDeliveryMsgCmd('ยืนยันนัดรับรถ BK-1028')).toEqual({ q: 'BK-1028' })
    expect(parseLineCommand('ข้อความนัดรับรถ วิภา')).toMatchObject({ type: 'dlvmsg', q: 'วิภา' })
    expect(parseLineCommand('ตกลงวันรับรถ วิภา').type).not.toBe('dlvmsg')
  })
  it('builds forwardable message; asks for a date first', async () => {
    const rows = [fsDoc('b1', { custName: 'คุณวิภา สุขใจ', bookingNo: 'BK-1028', status: 'รอส่งมอบ', salesName: 'สมศรี', deliveryDate: '2026-12-22', deliveryTime: '14:00', model: 'S07', shareToken: 'ABCDEFGHJKLMNPQRSTUVWX' }), fsDoc('b2', { custName: 'คุณเอก', bookingNo: 'BK-2', status: 'รอรถ', salesName: 'สมศรี' })]
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => rows })))
    const t = await lineDeliveryMsg({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { q: 'วิภา' }, 'สมศรี')
    expect(t).toContain('22/12/2569 เวลา 14:00 น.'); expect(t).toContain('\n\u2063\n'); expect(t).toContain('track.html?t=ABCDEFGHJKLMNPQRSTUVWX')
    expect(await lineDeliveryMsg({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { q: 'เอก' }, 'สมศรี')).toContain('ยังไม่มีวันนัดส่งมอบ')
  })
})
