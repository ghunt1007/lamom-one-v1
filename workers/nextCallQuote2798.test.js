// (v1.0.2798) โทรตามใบเสนอแล้วนัดต่อ → นัดใหม่ยังผูกกับใบเสนอเดิม (LINE + LAMI)
import { describe, it, expect, vi, afterEach } from 'vitest'
import { lineCallResult } from './daily-report.js'
import { runLamiCommand } from '../src/utils/lamiCommands.js'
const S = v => ({ stringValue: String(v) })
afterEach(() => vi.unstubAllGlobals())
describe('next call keeps the quote', () => {
  it('LINE', async () => {
    let made = null
    vi.stubGlobal('fetch', vi.fn(async (url, opt = {}) => {
      const u = String(url), ok = j => ({ ok: true, status: 200, json: async () => j, text: async () => JSON.stringify(j) })
      if (u.endsWith(':runQuery')) return ok([{ document: { name: 'projects/p/databases/(default)/documents/followups/f1', fields: { customerId: S('c1'), status: S('pending'), dueDate: S('2026-01-01'), sourceQuotationId: S('q1') } } }])
      if (opt.method === 'POST' && u.endsWith('/followups')) made = JSON.parse(opt.body).fields
      return ok({})
    }))
    await lineCallResult({ FIREBASE_PROJECT_ID: 'p' }, 'tok', { id: 'c1', firstName: 'วิภา' }, { note: 'ขอคิดดูก่อน', when: 'อีก3วัน' }, 'เซลส์')
    expect(made.sourceQuotationId).toEqual(S('q1'))
  })
  it('LAMI', async () => {
    const made = []
    const db = { listDocs: async () => [{ id: 'f1', customerId: 'c1', status: 'pending', dueDate: '2026-01-01', sourceQuotationId: 'q1' }], createDoc: async (c, d) => { made.push([c, d]); return 'x' }, updateDocData: async () => {} }
    await runLamiCommand({ kind: 'log', customer: { id: 'c1', firstName: 'วิภา', stage: 'pp' }, contacted: true, text: 'ขอคิดดูก่อน', today: '2026-12-23', next: { dueDate: '2026-12-26' } }, { db })
    expect(made.find(x => x[0] === 'followups')[1].sourceQuotationId).toBe('q1')
  })
})
