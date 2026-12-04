import { describe, it, expect, vi, afterEach } from 'vitest'

const fsDoc = (id, fields) => ({ document: { name: `projects/p/databases/(default)/documents/x/${id}`, fields } })
const S = v => ({ stringValue: v })
describe('runCcAutoHandoffJob (v1.0.1731)', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })
  it('notifies the new dept, writes lastHandoff + ccStage, inits silently', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-05T03:00:00Z')) // 10:00 ไทย
    const calls = []
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
      const body = opt.body ? JSON.parse(opt.body) : null
      calls.push({ url: String(url), body })
      const ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
      if (String(url).includes('/settings/command_sla')) return ok({ name: 'projects/p/databases/(default)/documents/settings/command_sla', fields: { autoHandoff: { booleanValue: true } } })
      if (String(url).endsWith(':runQuery')) {
        const col = body.structuredQuery.from[0].collectionId
        if (col === 'bookings') return ok([
          fsDoc('b1', { bookingNo: S('B1'), custName: S('สมชาย ใจดี'), phone: S('1'), model: S('S07'), price: { integerValue: '1' }, bookingDate: S('2026-12-01'), status: S('จองรอไฟแนนซ์'), finStatus: S('ผ่าน'), ccStage: S('finance:finance'), salesName: S('เอ') }),
          fsDoc('b2', { bookingNo: S('B2'), custName: S('ข'), phone: S('1'), model: S('S07'), price: { integerValue: '1' }, bookingDate: S('2026-12-01'), status: S('จองรอไฟแนนซ์'), finStatus: S('รอผล') }),
        ])
        if (col === 'users') return ok([fsDoc('u1', { role: S('manager'), displayName: S('ผจก') })])
        if (col === 'line_sales_targets') return ok([fsDoc('L1', { name: S('ผจก'), userId: S('Uabc') })])
        return ok([])
      }
      if (String(url).endsWith('/message/quota') && globalThis.__q) return ok({ type: 'limited', value: 300 })
      if (String(url).endsWith('/quota/consumption') && globalThis.__q) return ok({ totalUsage: 290 })
      return ok({})
    }))
    const { runCcAutoHandoffJob } = await import('./daily-report.js')
    const r = await runCcAutoHandoffJob({ FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_ACCESS_TOKEN: 't', ALLOWED_ORIGIN: 'https://app' }, 'tok')
    expect(r).toMatchObject({ moved: 1, init: 1, notified: 1 })
    const commits = calls.filter(c => c.url.endsWith(':commit'))
    const notif = commits.find(c => c.body.writes[0].update.name.includes('/notifications/'))
    expect(notif.body.writes[0].update.fields.title.stringValue).toBe('📥 งานเข้าฝ่ายสต็อกรถ 1 ใบ')
    const bw = commits.find(c => c.body.writes[0].update.name.includes('/bookings/')).body.writes
    expect(bw.map(w => [w.update.name.split('/').pop(), w.updateMask.fieldPaths.join(',')])).toEqual([['b1', 'ccStage,lastHandoff,handoffLog'], ['b2', 'ccStage']])
    expect(bw[0].update.fields.ccStage.stringValue).toBe('stock:stock')
    expect(calls.some(c => c.url.includes('api.line.me') && c.body?.to === 'Uabc')).toBe(true)
    // (v1.0.1765) โควตา LINE ใกล้หมด → แจ้งในแอปอย่างเดียว ไม่ push LINE
    calls.length = 0; globalThis.__q = true
    try {
      await runCcAutoHandoffJob({ FIREBASE_PROJECT_ID: 'p', LINE_CHANNEL_ACCESS_TOKEN: 't', ALLOWED_ORIGIN: 'https://app' }, 'tok')
      expect(calls.some(c => c.url.includes('/message/push'))).toBe(false)
      expect(calls.some(c => c.url.endsWith(':commit'))).toBe(true)
    } finally { delete globalThis.__q }
  })
  it('does nothing at night or when switched off', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-04T18:00:00Z'))
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    const { runCcAutoHandoffJob } = await import('./daily-report.js')
    expect(await runCcAutoHandoffJob({ FIREBASE_PROJECT_ID: 'p' }, 'tok')).toBe(null)
    expect(f).not.toHaveBeenCalled()
  })
  it('runs only in the first 10 minutes of each half hour (v1.0.1748)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-05T03:15:00Z'))
    const f = vi.fn(); vi.stubGlobal('fetch', f)
    const { runCcAutoHandoffJob } = await import('./daily-report.js')
    expect(await runCcAutoHandoffJob({ FIREBASE_PROJECT_ID: 'p' }, 'tok')).toBe(null)
    expect(f).not.toHaveBeenCalled()
  })
})
