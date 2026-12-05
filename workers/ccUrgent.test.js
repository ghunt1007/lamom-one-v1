import { describe, it, expect, vi, afterEach } from 'vitest'

const fsDoc = (id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/x/${id}`, fields } })
const S = v => ({ stringValue: v })
describe('LINE urgent (v1.0.1740)', () => {
  it('booking message from LINE (v1.0.1752)', async () => {
    const calls = setup()
    const { lineBookingMsg } = await import('./daily-report.js')
    expect(await lineBookingMsg({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { bookingNo: 'BK1000', note: 'เอกสารครบ' }, 'ฟ้า')).toBe('💬 ส่งข้อความในใบจอง BK1000 แล้ว')
    const p = calls.find(c => c.method === 'PATCH')
    expect(p.body.fields.handoffLog.arrayValue.values[0].mapValue.fields.t.stringValue).toBe('msg')
  })
  afterEach(() => { vi.unstubAllGlobals() })
  const setup = () => {
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
      const body = opt.body ? JSON.parse(opt.body) : null
      calls.push({ url: String(url), body, method: opt.method })
      const ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
      if (String(url).includes('/settings/command_sla')) return ok({ name: 'x', fields: {} })
      if (String(url).endsWith(':runQuery')) {
        const col = body.structuredQuery.from[0].collectionId
        if (col === 'bookings') return ok([fsDoc('b1', { bookingNo: S('BK1000'), custName: S('สมชาย ใจดี'), phone: S('1'), model: S('S07'), price: { integerValue: '1' }, bookingDate: S('2026-12-01'), status: S('จองรอไฟแนนซ์'), finStatus: S('รอผล'), salesName: S('เอ') })])
        if (col === 'users') return ok([fsDoc('u1', { role: S('finance'), displayName: S('การเงิน') })])
        return ok([])
      }
      return ok({})
    }))
    return calls
  }
  it('maps the command', async () => {
    const { parseLineCommand } = await import('./daily-report.js')
    expect(parseLineCommand('ด่วน BK1000 ลูกค้าขอรับศุกร์')).toEqual({ type: 'urgent', bookingNo: 'BK1000', on: true, note: 'ลูกค้าขอรับศุกร์' })
  })
  it('sets urgent and hands off to the current dept', async () => {
    const calls = setup()
    const { lineUrgent } = await import('./daily-report.js')
    const r = await lineUrgent({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { bookingNo: 'bk1000', on: true, note: 'ลูกค้าขอรับศุกร์' }, { isOwner: true, name: '' })
    expect(r).toMatch(/^🔥 ตั้ง BK1000 สมชาย เป็นงานด่วนแล้ว — แจ้งฝ่ายการเงิน/)
    const p = calls.find(c => c.method === 'PATCH')
    expect(p.url).toMatch(/updateMask.fieldPaths=ccUrgent&updateMask.fieldPaths=lastHandoff&updateMask.fieldPaths=handoffLog/)
    expect(p.body.fields.ccUrgent.booleanValue).toBe(true)
    const n = calls.find(c => c.url.endsWith(':commit'))
    expect(n.body.writes[0].update.fields.title.stringValue).toMatch(/^🔥 ด่วน · /)
  })
  it('plain handoff from LINE: แจ้งฝ่าย BK… (v1.0.1766)', async () => {
    const { parseLineCommand, lineUrgent } = await import('./daily-report.js')
    expect(parseLineCommand('แจ้งฝ่าย BK1000 เอกสารครบแล้ว')).toEqual({ type: 'urgent', bookingNo: 'BK1000', on: true, plain: true, note: 'เอกสารครบแล้ว' })
    expect(parseLineCommand('แจ้ง BK1000')).toEqual({ type: 'urgent', bookingNo: 'BK1000', on: true, plain: true })
    expect(parseLineCommand('วิธีแจ้งฝ่าย')).toEqual({ type: 'ccguide' })
    const calls = setup()
    const r = await lineUrgent({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { bookingNo: 'BK1000', on: true, plain: true, note: 'เอกสารครบ' }, { isOwner: false, name: 'เอ' })
    expect(r).toMatch(/^📣 แจ้งฝ่ายการเงิน\/ไฟแนนซ์แล้ว: BK1000 สมชาย|^📣 แจ้งฝ่ายการเงินแล้ว/)
    const p = calls.find(c => c.method === 'PATCH')
    expect(p.url).not.toMatch(/ccUrgent/)
    expect(p.body.fields.handoffLog.arrayValue.values[0].mapValue.fields.note.stringValue).toBe('เอกสารครบ')
    const n = calls.find(c => c.url.endsWith(':commit'))
    expect(n.body.writes[0].update.fields.title.stringValue).not.toMatch(/ด่วน/)
  })
  it('sellers only their own bookings', async () => {
    setup()
    const { lineUrgent } = await import('./daily-report.js')
    expect(await lineUrgent({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { bookingNo: 'BK1000', on: true }, { isOwner: false, name: 'บี' })).toMatch(/^🔒/)
    expect(await lineUrgent({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { bookingNo: 'BK1000', on: false }, { isOwner: false, name: 'เอ' })).toMatch(/^ยกเลิกงานด่วน BK1000/)
  })
})

import { parseLineCommand as plc1779 } from './daily-report.js'
describe('v1.0.1779 LINE ถามงานด่วน/เรื่องที่ฉันแจ้ง', () => {
  it('route', () => {
    expect(plc1779('มีงานด่วนไหม')).toEqual({ type: 'ccstat', what: 'ccurgent' })
    expect(plc1779('เรื่องที่ฉันแจ้งไปรับยัง')).toEqual({ type: 'ccstat', what: 'ccmine' })
    expect(plc1779('ฝ่ายไหนช้าสุด')).toEqual({ type: 'ccstat', what: 'ccspeed' })
    expect(plc1779('ด่วน BK-1028 ลูกค้ารอ').type).toBe('urgent')
  })
})
