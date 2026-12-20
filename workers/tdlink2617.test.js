// (v1.0.2617) LINE "ลิงก์นัดทดลองขับ <ชื่อ>" + ปุ่ม "✅ ตกลงเลื่อน"
import { describe, it, expect, vi, afterEach } from 'vitest'
import { parseLineCommand, lineTdLink } from './daily-report.js'
import { parseTdLinkCmd, pickTdForLink } from '../src/utils/tdShare.js'

const fsDoc = (id, f) => ({ document: { name: `p/test_drives/${id}`, fields: Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'number' ? { integerValue: String(v) } : { stringValue: String(v) }])) } })
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
const plus = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
afterEach(() => vi.unstubAllGlobals())

describe('test-drive link command (v1.0.2617)', () => {
  it('parses without stealing other commands', () => {
    expect(parseTdLinkCmd('ลิงก์นัดทดลองขับ วิภา')).toEqual({ q: 'วิภา', kind: 'td' })
    expect(parseTdLinkCmd('ข้อความนัดทดลองขับ คุณวิภา')).toEqual({ q: 'วิภา', kind: 'td' })
    expect(parseTdLinkCmd('ลิงก์นัดโชว์รูม วิภา')).toEqual({ q: 'วิภา', kind: 'showroom' })
    expect(parseTdLinkCmd('ข้อความนัดเข้าโชว์รูม วิภา')).toEqual({ q: 'วิภา', kind: 'showroom' })
    expect(parseTdLinkCmd('ลิงก์นัด 0812345678')).toEqual({ q: '0812345678' })
    expect(parseLineCommand('ลิงก์นัดทดลองขับ วิภา')).toMatchObject({ type: 'tdlink', q: 'วิภา' })
    expect(parseLineCommand('ข้อความนัดรับรถ วิภา').type).toBe('dlvmsg')
    expect(parseLineCommand('ลิงก์ใบเสนอ วิภา').type).not.toBe('tdlink')
    expect(parseLineCommand('นัดทดลองขับ วิภา พรุ่งนี้ 10:00').type).not.toBe('tdlink')
  })
  it('picks upcoming open drives by name or phone', () => {
    const rows = [{ id: 'a', customerName: 'วิภา สุขใจ', phone: '081-234-5678', date: plus(2), time: '10:00', status: 'scheduled' }, { id: 'b', customerName: 'วิภา สุขใจ', date: plus(-1), status: 'scheduled' }, { id: 'c', customerName: 'วิภา สุขใจ', date: plus(1), status: 'cancelled' }]
    expect(pickTdForLink(rows, 'วิภา', today).map(r => r.id)).toEqual(['a'])
    expect(pickTdForLink(rows, '0812345678', today).map(r => r.id)).toEqual(['a'])
  })
  it('builds forwardable message with link; creates token when missing', async () => {
    const rows = [fsDoc('t1', { customerName: 'คุณวิภา สุขใจ', staff: 'สมศรี', date: plus(2), time: '10:00', status: 'scheduled', model: 'S07' })]
    const f = vi.fn(async () => ({ ok: true, json: async () => rows }))
    vi.stubGlobal('fetch', f)
    const t = await lineTdLink({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { q: 'วิภา' }, 'สมศรี')
    expect(t).toContain('\n\u2063\n'); expect(t).toMatch(/td\.html\?t=[A-Za-z0-9]{22}/); expect(t).toContain('ขอยืนยันนัดทดลองขับ')
    expect(f.mock.calls.some(c => String(c[0]).includes('test_drives/t1?updateMask.fieldPaths=shareToken'))).toBe(true)
    expect(await lineTdLink({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { q: 'วิภา' }, 'คนอื่น')).toContain('ไม่พบนัด')
  })
})
