import { describe, it, expect } from 'vitest'
import { handleAgentView, publicAgent } from './agentPortal.js'

const T = 'ABCDEFGHJKLMNPQRSTUVWX'
const fl = { id: 'f1', kind: 'freelance', name: 'สมชาย', code: 'FABC12', rate: 3000, paid: 1000, portalToken: T, payHistory: [{ at: '2026-12-01T03:00:00Z', amount: 1000 }], bankAccount: '123' }
const rows = [
  { firstName: 'คุณวิภา', lastName: 'ใจดี', phone: '0812345678', stage: 'delivered', referralCode: 'FABC12', createdAt: '2026-12-02T03:00:00Z', interestedModel: 'S07' },
  { firstName: 'มานะ', stage: 'lead', referralCode: 'FABC12', createdAt: '2026-12-03T03:00:00Z' },
]
const url = t => new URL('https://x/agent/view?t=' + t)

describe('agent portal', () => {
  it('shows own numbers, short names, no phones or bank', async () => {
    const r = await handleAgentView(url(T), { findAgent: async () => fl, customersOf: async () => rows, shop: async () => ({ name: 'โชว์รูม', phone: '021234567' }), today: '2026-12-29', now: 1 }, '1.1.1.1')
    expect(r.status).toBe(200)
    const a = r.body.a
    expect(a.leads.map(l => l.name)).toEqual(['มานะ', 'วิภา ใ.'])
    expect(a.money).toEqual({ rate: 3000, earned: 3000, paid: 1000, owed: 2000 })
    expect(a.stats).toMatchObject({ leads: 2, sold: 1, open: 1, leadsMonth: 2 })
    expect(JSON.stringify(r.body)).not.toMatch(/0812345678|bankAccount|123"/)
    expect(a.link).toMatch(/lead\.html\?ref=FABC12$/)
  })
  it('bad or wrong token → 404', async () => {
    expect((await handleAgentView(url('short'), {})).status).toBe(404)
    expect((await handleAgentView(url(T), { findAgent: async () => ({ ...fl, portalToken: 'ZZZZZZZZZZZZZZZZZZZZZZ' }) }, '2.2.2.2')).status).toBe(404)
    expect((await handleAgentView(url(T), { findAgent: async () => ({ ...fl, kind: '' }) }, '3.3.3.3')).status).toBe(404)
    expect((await handleAgentView(url(T), { findAgent: async () => null, shop: async () => ({ phone: '02' }) }, '4.4.4.4')).body.tel).toBe('02')
  })
  it('publicAgent with no rate', () => {
    expect(publicAgent({ ...fl, rate: 0, paid: 0, commission: 0 }, rows).money.earned).toBe(0)
  })
})
