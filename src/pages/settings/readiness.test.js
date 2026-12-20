import { describe, it, expect } from 'vitest'
import { readinessItems, readinessSummary } from './readiness.js'

const NOW = Date.UTC(2026, 10, 15, 6, 0, 0)
const full = { line: { configured: true, quota: { limited: true, limit: 300, used: 10, left: 290, pct: 3 } }, meta: { configured: true, pages: [{ id: '1' }] }, ai: { configured: true }, leadHook: { configured: true } }
const by = (items, id) => items.find(i => i.id === id)

describe('readinessItems', () => {
  it('ทุกอย่างพร้อม → ok ทั้งหมด', () => {
    const it2 = readinessItems({ status: full, auto: { publicForm: true, aiReply: true, leadAlert: true, statusLine: true, apptLine: true, serviceDueLine: true, jobReadyLine: true, rateAskLine: true, statusAsk: true }, lastBackupMs: NOW - 3600e3, sheet: { ok: true }, company: { nameTh: 'บริษัท ทดสอบ', phone: '02-123-4567' }, financeBanks: [{ name: 'ก', rates: { 60: 2.79 } }], reports: { morningAt: new Date(NOW - 3600e3).toISOString(), morningOk: true, eveningAt: new Date(NOW - 7200e3).toISOString(), eveningOk: true }, now: NOW })
    expect(readinessSummary(it2)).toEqual({ ok: it2.length, todo: 0, unknown: 0, total: it2.length })
  })
  it('ไม่มีสถานะจาก worker → unknown ไม่เดาว่าผ่าน', () => {
    const r = readinessItems({ status: null, auto: { publicForm: false }, now: NOW })
    expect(by(r, 'line').state).toBe('unknown')
    expect(by(r, 'publicform').state).toBe('todo')
  })
  it('สวิตช์ข้อความถึงลูกค้าทาง LINE: บอกตัวที่ยังปิด (v1.0.1277)', () => {
    const c = by(readinessItems({ status: full, auto: { statusLine: true, apptLine: true }, now: NOW }), 'custline')
    expect(c.state).toBe('todo'); expect(c.label).toContain('2/6'); expect(c.hint).toContain('แจ้งรถซ่อมเสร็จ'); expect(c.hint).not.toContain('แจ้งสถานะรถ ·')
    expect(by(readinessItems({ status: full, auto: { _noAccess: true }, now: NOW }), 'custline').state).toBe('unknown')
  })
  it('อัตราดอกเบี้ยไฟแนนซ์จริง (v1.0.1283)', () => {
    expect(by(readinessItems({ status: full, auto: {}, financeBanks: [], now: NOW }), 'finrates').state).toBe('todo')
    expect(by(readinessItems({ status: full, auto: {}, financeBanks: [{ name: 'ก', rates: { 60: 0 } }, { name: 'ข', deleted: true, rates: { 60: 3 } }], now: NOW }), 'finrates').state).toBe('todo')
    expect(by(readinessItems({ status: full, auto: {}, financeBanks: null, now: NOW }), 'finrates').state).toBe('unknown')
    expect(by(readinessItems({ status: full, auto: {}, now: NOW }), 'finrates')).toBeUndefined()
  })
  it('ลูกค้าที่จองอยู่ผูก LINE (v1.0.1289)', () => {
    const bk = [{ status: 'รอรถ', lineUserId: 'U1' }, { status: 'รอรถ' }, { status: 'ส่งมอบแล้ว' }, { status: 'รอรถ', deleted: true }]
    const c = by(readinessItems({ status: full, auto: {}, bookings: bk, now: NOW }), 'custlink')
    expect(c.state).toBe('todo'); expect(c.label).toContain('1/2'); expect(c.hint).toContain('ยังไม่ผูก 1 คน')
    expect(by(readinessItems({ status: full, auto: {}, bookings: [{ status: 'รอรถ', lineUserId: 'U1' }], now: NOW }), 'custlink').state).toBe('ok')
    expect(by(readinessItems({ status: full, auto: {}, bookings: [{ status: 'ส่งมอบแล้ว' }], now: NOW }), 'custlink')).toBeUndefined()
    expect(by(readinessItems({ status: full, auto: {}, now: NOW }), 'custlink')).toBeUndefined()
  })
  it('Meta ต้องมีเพจอย่างน้อย 1 เพจ', () => {
    const r = readinessItems({ status: { ...full, meta: { configured: true, pages: [] } }, auto: {}, now: NOW })
    expect(by(r, 'meta').state).toBe('todo')
  })
  it('สวิตช์: อ่านสิทธิ์ไม่ได้ → unknown, leadAlert ค่าเริ่มต้นเปิด', () => {
    expect(by(readinessItems({ status: full, auto: { _noAccess: true }, now: NOW }), 'aireply').state).toBe('unknown')
    expect(by(readinessItems({ status: full, auto: {}, now: NOW }), 'leadalert').state).toBe('ok')
    expect(by(readinessItems({ status: full, auto: { leadAlert: false }, now: NOW }), 'leadalert').state).toBe('todo')
  })
  it('สำรองข้อมูลเก่าเกิน 36 ชม. → todo, ไม่มีประวัติ → unknown', () => {
    expect(by(readinessItems({ status: full, auto: {}, lastBackupMs: NOW - 40 * 3600e3, now: NOW }), 'backup').state).toBe('todo')
    expect(by(readinessItems({ status: full, auto: {}, now: NOW }), 'backup').state).toBe('unknown')
  })
  it('Google Sheet: เปิดได้ → ok, ยังไม่แชร์ → todo พร้อมอีเมลที่ต้องแชร์, ตรวจไม่ได้ → unknown', () => {
    expect(by(readinessItems({ status: full, auto: {}, sheet: { ok: true }, now: NOW }), 'sheet').state).toBe('ok')
    const t = by(readinessItems({ status: full, auto: {}, sheet: { code: 'not_shared', shareWith: 'bot@demo.iam.gserviceaccount.com' }, now: NOW }), 'sheet')
    expect(t.state).toBe('todo'); expect(t.hint).toContain('bot@demo.iam.gserviceaccount.com')
    expect(by(readinessItems({ status: full, auto: {}, now: NOW }), 'sheet').state).toBe('unknown')
  })
})

describe('LINE quota readiness (v1.0.1160)', () => {
  const by = (items, id) => items.find(i => i.id === id)
  const NOW = Date.UTC(2026, 10, 16, 6, 0, 0)
  const st = quota => ({ line: { configured: true, quota }, meta: { configured: true, pages: [{ id: '1' }] }, ai: { configured: true }, leadHook: { configured: true } })
  it('ok under 80%, todo from 80%, unknown when unreadable, absent without LINE', () => {
    expect(by(readinessItems({ status: st({ limited: true, limit: 300, used: 30, left: 270, pct: 10 }), auto: {}, now: NOW }), 'linequota').state).toBe('ok')
    expect(by(readinessItems({ status: st({ limited: false, used: 5000 }), auto: {}, now: NOW }), 'linequota').state).toBe('ok')
    const t = by(readinessItems({ status: st({ limited: true, limit: 300, used: 290, left: 10, pct: 97 }), auto: {}, now: NOW }), 'linequota')
    expect(t.state).toBe('todo'); expect(t.hint).toContain('เหลือ 10')
    expect(by(readinessItems({ status: st(null), auto: {}, now: NOW }), 'linequota').state).toBe('unknown')
    expect(by(readinessItems({ status: { line: { configured: false } }, auto: {}, now: NOW }), 'linequota')).toBeUndefined()
  })
})

describe('report readiness (v1.0.1161)', () => {
  const by = (items, id) => items.find(i => i.id === id)
  const NOW = Date.UTC(2026, 10, 16, 12, 0, 0)
  const st = { line: { configured: false }, meta: { configured: false } }
  it('ok / failed with reason / stale / unknown', () => {
    const fresh = new Date(NOW - 3600e3).toISOString()
    expect(by(readinessItems({ status: st, auto: {}, reports: { eveningAt: fresh, eveningOk: true, eveningError: '' }, now: NOW }), 'report_evening').state).toBe('ok')
    const bad = by(readinessItems({ status: st, auto: {}, reports: { eveningAt: fresh, eveningOk: false, eveningError: 'LINE: monthly limit' }, now: NOW }), 'report_evening')
    expect(bad.state).toBe('todo'); expect(bad.hint).toContain('monthly limit')
    const old = by(readinessItems({ status: st, auto: {}, reports: { morningAt: '2026-11-14T02:00:05.000Z', morningOk: true }, now: NOW }), 'report_morning')
    expect(old.state).toBe('todo'); expect(old.hint).toMatch(/14\/11\/(2026|2569) 09:00/)
    expect(by(readinessItems({ status: st, auto: {}, now: NOW }), 'report_morning').state).toBe('unknown')
  })
})

describe('company profile readiness (v1.0.1192)', () => {
  it('needs a name and a showroom phone; never filled → todo; unreadable → unknown', () => {
    expect(by(readinessItems({ company: { nameTh: 'บ.ทดสอบ', phone: 'โทร 081-234-5678' }, now: NOW }), 'company').state).toBe('ok')
    const noPhone = by(readinessItems({ company: { nameTh: 'บ.ทดสอบ', phone: '' }, now: NOW }), 'company')
    expect(noPhone.state).toBe('todo'); expect(noPhone.hint).toContain('เบอร์โทรโชว์รูม'); expect(noPhone.hint).not.toContain('ชื่อบริษัท')
    const none = by(readinessItems({ company: null, now: NOW }), 'company')
    expect(none.state).toBe('todo'); expect(none.hint).toContain('ชื่อบริษัท และ เบอร์โทรโชว์รูม'); expect(none.link).toBe('/settings/company')
    expect(by(readinessItems({ now: NOW }), 'company').state).toBe('unknown')
  })
})
