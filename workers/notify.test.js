import { describe, it, expect } from 'vitest'
import { cleanNotify, notifyTargets, notificationWrites, handleNotify } from './notify.js'

const users = [
  { id: 'own', role: 'owner', displayName: 'เจ้าของ' },
  { id: 'fin1', role: 'finance', displayName: 'บัญชี หนึ่ง' },
  { id: 'fin2', role: 'finance', displayName: 'บัญชี สอง', active: false },
  { id: 's1', role: 'sales', displayName: 'สมชาย ใจดี' },
  { id: 's2', role: 'sales', displayName: 'Sales B' },
  { id: 'hr1', role: 'hr', displayName: 'HR' },
  { id: 'p1', role: 'pending', displayName: 'สมชาย' },
]
const staff = [{ uid: 's2', firstName: 'วิชัย', lastName: 'ขายดี', nickname: 'บอย' }]

describe('cleanNotify', () => {
  it('needs a title and at least one recipient group', () => {
    expect(cleanNotify({ title: '', roles: ['finance'] })).toBe(null)
    expect(cleanNotify({ title: 'x' })).toBe(null)
    expect(cleanNotify({ title: 'x', roles: ['owner', 'admin'] })).toBe(null)
  })
  it('keeps only allowed roles, safe links, trimmed text', () => {
    const n = cleanNotify({ title: ' t ', roles: ['finance', 'owner'], link: '//evil.com', body: 'b'.repeat(2000), exclude: ['a', ''] })
    expect(n.roles).toEqual(['finance'])
    expect(n.link).toBe('')
    expect(n.body.length).toBe(1000)
    expect(n.title).toBe('t')
    expect(n.exclude).toEqual(['a'])
    expect(cleanNotify({ title: 't', names: ['A'], link: '/crm/bookings' }).link).toBe('/crm/bookings')
  })
})

describe('notifyTargets', () => {
  it('picks everyone in the role except owner/admin, inactive, pending and the sender', () => {
    expect(notifyTargets(users, [], { roles: ['finance'] }, 'x')).toEqual(['fin1'])
    expect(notifyTargets(users, [], { roles: ['finance'] }, 'fin1')).toEqual([])
  })
  it('matches names by display name, first word, nickname or full staff name', () => {
    expect(notifyTargets(users, staff, { names: ['สมชาย'] })).toEqual(['s1'])
    expect(notifyTargets(users, staff, { names: ['คุณสมชาย ใจดี'] })).toEqual(['s1'])
    expect(notifyTargets(users, staff, { names: ['บอย'] })).toEqual(['s2'])
    expect(notifyTargets(users, staff, { names: ['วิชัย ขายดี'] })).toEqual(['s2'])
    expect(notifyTargets(users, staff, { names: ['ไม่มีคนนี้'] })).toEqual([])
  })
  it('skips uids already notified directly', () => {
    expect(notifyTargets(users, staff, { names: ['สมชาย'], roles: ['hr'], exclude: ['s1'] })).toEqual(['hr1'])
  })
})

describe('notificationWrites + handleNotify', () => {
  it('builds one create per recipient with userId', () => {
    let i = 0
    const w = notificationWrites('p', ['a', 'b'], { type: 'finance', title: 't', body: 'b', link: '/x' }, '2026-11-10T00:00:00.000Z', () => 'id' + (++i))
    expect(w).toHaveLength(2)
    expect(w[0].update.name).toBe('projects/p/databases/(default)/documents/notifications/id1')
    expect(w[1].update.fields.userId.stringValue).toBe('b')
    expect(w[0].update.fields.read.booleanValue).toBe(false)
    expect(w[0].currentDocument).toEqual({ exists: false })
  })
  it('queries users and commits notifications', async () => {
    const calls = []
    const r = await handleNotify({ title: 'โอนแล้ว', roles: ['finance'], link: '/crm/bookings' }, {
      uid: 's1', projectId: 'p', getAccessToken: async () => 'tok',
      runQuery: async (tok, c) => (c === 'users' ? users : staff),
      fetch: async (url, opt) => { calls.push(JSON.parse(opt.body)); return { ok: true } },
    })
    expect(r).toEqual({ status: 200, body: { sent: 1, line: 0 } })
    expect(calls[0].writes[0].update.fields.userId.stringValue).toBe('fin1')
  })
  it('rejects empty requests and sends nothing when nobody matches', async () => {
    expect((await handleNotify({}, {})).status).toBe(400)
    const r = await handleNotify({ title: 't', names: ['ไม่มี'] }, { uid: 'x', projectId: 'p', getAccessToken: async () => 't', runQuery: async (t, c) => (c === 'users' ? users : []), fetch: async () => { throw new Error('should not call') } })
    expect(r.body.sent).toBe(0)
  })
})

import { handoffLineTargets, handoffLineText } from './notify.js'
describe('handoff → LINE (v1.0.1718)', () => {
  it('matches recipients to registered LINE names (display name, first name, nickname)', () => {
    const targets = [{ name: 'บัญชี หนึ่ง', userId: 'Lfin' }, { name: 'บอย', userId: 'Lboy' }, { name: 'คนอื่น', userId: 'Lx' }, { name: 'บัญชี หนึ่ง', userId: 'Lfin' }]
    expect(handoffLineTargets(['fin1', 's2'], users, staff, targets)).toEqual(['Lfin', 'Lboy'])
    expect(handoffLineTargets([], users, staff, targets)).toEqual([])
  })
  it('builds a short text with the app link', () => {
    expect(handoffLineText({ title: 'T', body: 'B', link: '/crm/bookings?id=a' }, 'https://app.example/,https://x')).toBe('T\nB\n👉 https://app.example/crm/bookings?id=a')
  })
  it('pushes LINE for handoff (and request types since v1.0.1816), not system', async () => {
    const pushed = []
    const deps = {
      uid: 'own', projectId: 'p', getAccessToken: async () => 't', appUrl: 'https://a',
      runQuery: async (tok, c) => c === 'users' ? users : staff,
      fetch: async () => ({ ok: true }),
      pushLine: async (to, text) => { pushed.push([to, text]); return { sent: true } },
      lineTargets: async () => [{ name: 'บัญชี หนึ่ง', userId: 'Lfin' }],
    }
    const r = await handleNotify({ type: 'handoff', title: 'งานถึงฝ่ายการเงิน', roles: ['finance'], link: '/crm/bookings?id=a' }, deps)
    expect(r.body).toEqual({ sent: 1, line: 1 })
    expect(pushed[0][0]).toBe('Lfin')
    pushed.length = 0
    await handleNotify({ type: 'system', title: 'x', roles: ['finance'] }, deps)
    expect(pushed).toHaveLength(0)
  })
})

describe('handoffLineTargets names (v1.0.1726)', () => {
  it('adds LINE targets for explicitly named people', async () => {
    const { handoffLineTargets } = await import('./notify.js')
    expect(handoffLineTargets([], [], [], [{ name: 'น้องเอ', userId: 'U1' }, { name: 'อื่น', userId: 'U2' }], ['น้อง เอ'])).toEqual(['U1'])
  })
})

import { cleanNotify as cn1816, notificationWrites as nw1816, handleNotify as hn1816 } from './notify.js'
describe('notify apprRef + LINE types (v1.0.1816)', () => {
  it('keeps valid apprRef only and writes it', () => {
    expect(cn1816({ title: 'T', roles: ['hr'], apprRef: 'leave_requests/Ab1' }).apprRef).toBe('leave_requests/Ab1')
    expect(cn1816({ title: 'T', roles: ['hr'], apprRef: '../x' }).apprRef).toBeUndefined()
    const w = nw1816('p', ['u1'], { type: 'hr', title: 'T', body: '', link: '', apprRef: 'leave_requests/Ab1' }, 'now', () => 'id1')
    expect(w[0].update.fields.apprRef.stringValue).toBe('leave_requests/Ab1')
  })
  it('pushes LINE for request types, skips when quota low', async () => {
    const mk = low => ({ uid: 'me', projectId: 'p', getAccessToken: async () => 't', fetch: async () => ({ ok: true }),
      runQuery: async (tok, c) => c === 'users' ? [{ id: 'u1', role: 'hr', displayName: 'เอ' }] : [],
      pushLine: async () => ({ sent: true }), lineTargets: async () => [{ name: 'เอ', userId: 'L1' }], quotaLow: async () => low })
    expect((await hn1816({ type: 'hr', title: 'ขอลา', roles: ['hr'], apprRef: 'leave_requests/a1' }, mk(false))).body.line).toBe(1)
    expect((await hn1816({ type: 'hr', title: 'ขอลา', roles: ['hr'], apprRef: 'leave_requests/a1' }, mk(true))).body.line).toBe(0)
    expect((await hn1816({ type: 'hr', title: 'เอกสารรอตรวจ', roles: ['hr'] }, mk(false))).body.line).toBe(0)
    expect((await hn1816({ type: 'announce', title: 'ประชุม', roles: ['hr'] }, mk(false))).body.line).toBe(1)
    expect((await hn1816({ type: 'system', title: 'x', roles: ['hr'] }, mk(false))).body.line).toBe(0)
  })
})

import { handoffLineTargets as hlt } from './notify.js'
describe('handoffLineTargets staff aliases (v1.0.1836)', () => {
  it('full name on request reaches LINE registered by nickname', () => {
    const staff = [{ firstName: 'สมศรี', lastName: 'ใจดี', nickname: 'เอ' }]
    const targets = [{ name: 'เอ', userId: 'U1' }, { name: 'บี', userId: 'U2' }]
    expect(hlt([], [], staff, targets, ['สมศรี ใจดี'])).toEqual(['U1'])
    expect(hlt([], [], [{ firstName: 'สมศรี', lastName: 'ใจดี', nickname: 'เอ' }], [{ name: 'สมศรี', userId: 'U3' }], ['เอ'])).toEqual(['U3'])
    expect(hlt([], [], staff, targets, ['ซี'])).toEqual([])
  })
})

describe('owner gets coded approval from app requests (v1.0.1847)', () => {
  it('pushes owner once with code + quick option; others plain', async () => {
    const pushed = []
    const deps = { uid: 'me', projectId: 'p', getAccessToken: async () => 't', fetch: async () => ({ ok: true }),
      runQuery: async (tok, c) => c === 'users' ? [{ id: 'u1', role: 'hr', displayName: 'เอ' }, { id: 'u2', role: 'owner', displayName: 'บอส' }] : [],
      pushLine: async (to, text, opts) => { pushed.push({ to, text, opts }); return { sent: true } }, lineTargets: async () => [{ name: 'เอ', userId: 'L1' }, { name: 'บอส', userId: 'OWN' }], quotaLow: async () => false, ownerTarget: async () => 'OWN' }
    const r = await hn1816({ type: 'hr', title: 'ขอลา', roles: ['hr', 'owner'], apprRef: 'leave_requests/Ab1Cd2' }, deps)
    expect(r.body.line).toBe(2)
    expect(pushed.find(p => p.to === 'L1').text).not.toContain('อนุมัติ ab1cd')
    const o = pushed.filter(p => p.to === 'OWN')
    expect(o).toHaveLength(1)
    expect(o[0].text).toContain('↳ ตอบ: อนุมัติ ab1cd / ไม่อนุมัติ ab1cd')
    expect(o[0].opts).toEqual({ quick: true })
    pushed.length = 0
    await hn1816({ type: 'announce', title: 'ประชุม', roles: ['hr'] }, deps)
    expect(pushed.some(p => p.to === 'OWN')).toBe(false)
  })
})
