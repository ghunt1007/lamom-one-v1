// (v1.0.2616) ลิงก์ยืนยันนัดทดลองขับ: ลูกค้ากดยืนยัน / ขอเลื่อน / ให้โทรกลับ → เซลส์ได้ LINE
import { describe, it, expect, vi } from 'vitest'
import { handleTdView, handleTdReply } from './quoteShare.js'
import { publicTd, tdCanReply, tdReplyText, tdReplyBadge, tdShareUrl, tdLinkLine } from '../src/utils/tdShare.js'

const T = 'ABCDEFGHJKLMNPQRSTUVWX'
const today = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10)
const plus = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10)
const TD = { id: 'td1', shareToken: T, customerName: 'คุณวิภา สุขใจ', phone: '0812345678', model: 'DEEPAL S07', date: plus(1), time: '10:00', staff: 'สมศรี ใจดี', status: 'scheduled' }
const mk = (td = TD) => ({ findTd: async () => td, patchTd: vi.fn(async () => true), shop: async () => ({ name: 'โชว์รูมทดสอบ', phone: '021234567', address: 'ถนนทดสอบ' }), notifySeller: vi.fn(async () => true), notifyApp: vi.fn(async () => true), closedDays: async () => [plus(3)], today, now: Date.now() })
const post = (d, body, ip) => handleTdReply(new Request('https://w/td/reply', { method: 'POST', body: JSON.stringify({ t: T, ...body }) }), d, ip)
const view = (d, ip, p = '') => handleTdView(new URL('https://w/td/view?t=' + T + p), d, ip)

describe('test-drive link (v1.0.2616)', () => {
  it('public data has no phone / surname, BE date', () => {
    const v = publicTd(TD, { shop: { name: 'ร้าน', tel: '021234567' }, today })
    expect(v).toMatchObject({ first: 'วิภา', model: 'DEEPAL S07', time: '10:00', open: true, confirmed: false })
    expect(v.dateTh).toBe(`${plus(1).slice(8, 10)}/${plus(1).slice(5, 7)}/${Number(plus(1).slice(0, 4)) + 543}`)
    expect(JSON.stringify(v)).not.toMatch(/0812345678|สุขใจ|สมศรี/)
  })
  it('only open while the appointment is still ahead', () => {
    expect(tdCanReply(TD, today)).toBe(true)
    expect(tdCanReply({ ...TD, date: plus(-1) }, today)).toBe(false)
    expect(tdCanReply({ ...TD, status: 'done' }, today)).toBe(false)
    expect(tdCanReply({ ...TD, status: 'cancelled' }, today)).toBe(false)
    expect(tdCanReply({ ...TD, status: 'confirmed' }, today)).toBe(true)
  })
  it('view counts and returns map + closed days; preview does not count', async () => {
    const d = mk()
    const r = await view(d, '8.8.8.1')
    expect(r.status).toBe(200)
    expect(r.body.d.first).toBe('วิภา')
    expect(r.body.map).toContain('google.com/maps')
    expect(r.body.closed).toEqual([plus(3)])
    expect(d.patchTd.mock.calls[0][1].shareViews).toBe(1)
    const d2 = mk(); await view(d2, '8.8.8.2', '&p=1'); expect(d2.patchTd).not.toHaveBeenCalled()
    const r3 = await view({ ...mk(), findTd: async () => ({ ...TD, status: 'cancelled' }) }, '8.8.8.3')
    expect(r3.status).toBe(410); expect(r3.body.tel).toBe('021234567')
    const r4 = await view({ ...mk(), findTd: async () => ({ ...TD, shareToken: 'X'.repeat(22) }) }, '8.8.8.4')
    expect(r4.status).toBe(404)
  })
  it('confirm marks confirmed and tells seller (no call button)', async () => {
    const d = mk({ ...TD, moveWish: { date: plus(2), time: '11:00' } })
    const r = await post(d, { act: 'confirm' }, '8.8.9.1')
    expect(r.body.ok).toBe(true)
    expect(d.patchTd.mock.calls[0][1]).toMatchObject({ status: 'confirmed', moveWish: null })
    expect(d.notifySeller).toHaveBeenCalledWith('สมศรี ใจดี', expect.stringContaining('มาตามนัด'), [])
    const d2 = mk({ ...TD, custConfirmedAt: '2026-12-20T01:00:00Z' }); await post(d2, { act: 'confirm' }, '8.8.9.2'); expect(d2.patchTd).not.toHaveBeenCalled()
  })
  it('move: validates date, blocks closed day, BE text with phone', async () => {
    const d = mk()
    const bad = await post(d, { act: 'move', date: plus(3), time: '10:00' }, '8.8.9.3')
    expect(bad.status).toBe(400); expect(bad.body.error).toContain('ปิด')
    expect(bad.body.error).toContain(String(Number(plus(3).slice(0, 4)) + 543))
    const old = await post(d, { act: 'move', date: plus(-2), time: '10:00' }, '8.8.9.4'); expect(old.status).toBe(400)
    const r = await post(d, { act: 'move', date: plus(2), time: '14:00' }, '8.8.9.5')
    expect(r.body.ok).toBe(true); expect(r.body.when).toContain(String(Number(plus(2).slice(0, 4)) + 543))
    expect(d.patchTd.mock.calls[0][1].moveWish).toMatchObject({ date: plus(2), time: '14:00' })
    const [who, text, quick] = d.notifySeller.mock.calls[0]
    expect(who).toBe('สมศรี ใจดี'); expect(text).toMatch(/ขอเลื่อนเป็น .*14:00[\s\S]*0812345678/); expect(quick).toEqual([{ label: '✅ ตกลงเลื่อน', text: `เลื่อนนัดทดลองขับ วิภา ${plus(2).slice(8, 10)}/${plus(2).slice(5, 7)} 14:00` }, { label: '✅ โทรแล้ว', text: 'โทรแล้ว วิภา' }])
    expect(d.notifyApp.mock.calls[0][3]).toBe('/crm/testdrive')
  })
  it('call: once per hour; past appointments refuse', async () => {
    const d = mk()
    expect((await post(d, { act: 'call' }, '8.8.9.6')).body.ok).toBe(true)
    expect(d.patchTd.mock.calls[0][1].tdCallAt).toBeTruthy()
    const d2 = mk({ ...TD, tdCallAt: new Date().toISOString() }); await post(d2, { act: 'call' }, '8.8.9.7'); expect(d2.notifySeller).not.toHaveBeenCalled()
    const d3 = mk({ ...TD, date: plus(-1) }); expect((await post(d3, { act: 'call' }, '8.8.9.8')).status).toBe(400)
    expect((await post(mk(), { act: 'hack' }, '8.8.9.9')).status).toBe(400)
  })
  it('badge + link text', () => {
    expect(tdReplyBadge(TD, today)).toBe('')
    expect(tdReplyBadge({ ...TD, custConfirmedAt: 'x' }, today)).toContain('ยืนยัน')
    expect(tdReplyBadge({ ...TD, moveWish: { date: plus(2), time: '14:00' } }, today)).toContain('14:00')
    expect(tdReplyBadge({ ...TD, tdCallAt: 'x' }, today)).toContain('โทรกลับ')
    expect(tdReplyBadge({ ...TD, shareLastViewAt: 'x' }, today)).toContain('เปิดลิงก์')
    expect(tdReplyBadge({ ...TD, custConfirmedAt: 'x', date: plus(-1) }, today)).toBe('')
    expect(tdLinkLine(tdShareUrl(T))).toContain('/td.html?t=' + T)
    expect(tdReplyText(TD, 'call')).toContain('0812345678')
    // ร้านเลื่อนให้แล้ว (วันนัด = วันที่ขอ) → ไม่ค้าง
    expect(tdReplyBadge({ ...TD, date: plus(2), time: '14:00', moveWish: { date: plus(2), time: '14:00' }, custConfirmedAt: '' }, today)).toBe('')
    expect(publicTd({ ...TD, date: plus(2), time: '14:00', moveWish: { date: plus(2), time: '14:00' } }, { today }).wish).toBeUndefined()
  })
})

import { pickApptReminders, runApptRemind } from './apptRemind.js'
describe('17:00 test-drive reminder carries the link (v1.0.2616)', () => {
  const cust = { id: 'c1', firstName: 'วิภา', lineUserId: 'U' + 'a'.repeat(32) }
  it('existing token reused, missing token created and saved with lineRemindFor', async () => {
    const td = { ...TD, customerId: 'c1', date: '2026-12-22' }
    const a = pickApptReminders({ testDrives: [td], customers: [cust], tomorrow: '2026-12-22' })
    expect(a.send[0].text).toContain('/td.html?t=' + T)
    expect(a.send[0].extra).toBeUndefined()
    const b = pickApptReminders({ testDrives: [{ ...td, shareToken: '' }], customers: [cust], tomorrow: '2026-12-22', mkToken: () => 'Z'.repeat(22) })
    expect(b.send[0].text).toContain('ขอเลื่อนนัดได้ที่')
    expect(b.send[0].extra).toEqual({ shareToken: 'Z'.repeat(22) })
    const mark = vi.fn(async () => true), pushLine = vi.fn(async () => true)
    const list = async col => col === 'test_drives' ? [{ ...td, shareToken: '' }] : col === 'customers' ? [cust] : []
    await runApptRemind({ enabled: true, hour: 17, tomorrow: '2026-12-22', list, pushLine, mark, mkToken: () => 'Y'.repeat(22) })
    expect(mark.mock.calls[0][2]).toEqual({ lineRemindFor: { stringValue: '2026-12-22' }, shareToken: { stringValue: 'Y'.repeat(22) } })
    expect(pushLine.mock.calls[0][1]).toContain('Y'.repeat(22))
  })
})
