import { describe, it, expect } from 'vitest'
import { onlineNames, nextInQueue, matchStaff, pickOnlineSeller } from './onlineAssign.js'
import { createLead } from './leadIntake.js'
import { normalizeInboxAuto } from './inboxAuto.js'

const fsv = v => typeof v === 'string' ? { stringValue: v } : typeof v === 'boolean' ? { booleanValue: v } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fsv(x)])) } }
const doc = o => ({ name: 'x/' + (o.id || 'd'), fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fsv(v)])) })
const res = (body, ok = true) => ({ ok, status: ok ? 200 : 404, json: async () => body })

function fakeFs({ channel = { 'แอน': 'online', 'บี': 'online', 'ซี': 'showroom' }, last = '', staff = [], onlineAssign = true } = {}) {
  const writes = []
  const f = async (url, init = {}) => {
    const body = init.body ? JSON.parse(init.body) : null
    if (url.endsWith(':runQuery')) {
      const col = body.structuredQuery.from[0].collectionId
      if (col === 'master_data') return res([{ document: doc({ salesStaffChannel: channel }) }])
      if (col === 'staff') return res(staff.map(s => ({ document: doc(s) })))
      return res([])
    }
    if (url.includes('online_lead_rr')) { if (init.method === 'PATCH') { writes.push(body); return res({}) } return last ? res(doc({ lastName: last })) : res({}, false) }
    if (url.includes('inbox_auto')) return res(doc({ onlineAssign }))
    if (url.includes('/customers') && init.method === 'POST') { writes.push(body); return res({ name: 'p/customers/new1' }) }
    return res({}, false)
  }
  return { f, writes }
}
const env = { FIREBASE_PROJECT_ID: 'p' }

describe('online auto-assign', () => {
  it('queue helpers', () => {
    expect(onlineNames({ 'บี': 'online', 'แอน': 'online', 'ซี': 'showroom', 'คุณบี': 'online' })).toEqual(['บี', 'แอน'].sort((a, b) => a.localeCompare(b, 'th')))
    expect(nextInQueue(['ก', 'ข'], 'ก')).toBe('ข'); expect(nextInQueue(['ก', 'ข'], 'ข')).toBe('ก'); expect(nextInQueue(['ก'], 'x')).toBe('ก'); expect(nextInQueue([], '')).toBe('')
    expect(matchStaff('แอน', [{ firstName: 'แอนนา', lastName: 'ดี', nickname: 'แอน', companyIds: ['c2'] }])).toEqual({ name: 'แอนนา ดี', companyId: 'c2' })
    expect(matchStaff('โน', [])).toEqual({ name: 'โน', companyId: '' })
    expect(normalizeInboxAuto({}).onlineAssign).toBe(false)
  })
  it('picks next and remembers', async () => {
    const { f, writes } = fakeFs({ last: 'บี' })
    const names = onlineNames({ 'แอน': 'online', 'บี': 'online' })
    const p = await pickOnlineSeller(env, 't', f)
    expect(p.name).toBe(nextInQueue(names, 'บี'))
    expect(writes[0].fields.lastName.stringValue).toBe(p.name)
  })
  it('no team → null', async () => {
    const { f } = fakeFs({ channel: {} })
    expect(await pickOnlineSeller(env, 't', f)).toBe(null)
  })
  it('createLead assigns unowned online lead when switched on', async () => {
    const { f, writes } = fakeFs({ staff: [{ firstName: 'แอน', lastName: 'ใจดี', companyId: 'c9' }] })
    const lead = { first: 'ลูกค้า', last: '', phone: '0811111111', source: 'facebook', assignedTo: '' }
    const r = await createLead(env, 't', lead, { fetchImpl: f })
    expect(r.created).toBe(true)
    expect(lead.assignedTo).toMatch(/แอน ใจดี|บี/)
    const cust = writes.find(w => w.fields?.phone)
    expect(cust.fields.assignedTo.stringValue).toBe(lead.assignedTo)
  })
  it('walk-in or owned leads untouched', async () => {
    const { f } = fakeFs()
    const a = { first: 'ก', phone: '0811111112', source: 'walk-in', assignedTo: '' }
    await createLead(env, 't', a, { fetchImpl: f })
    expect(a.assignedTo).toBe('')
    const b = { first: 'ข', phone: '0811111113', source: 'facebook', assignedTo: 'เซลส์เดิม' }
    await createLead(env, 't', b, { fetchImpl: f })
    expect(b.assignedTo).toBe('เซลส์เดิม')
  })
})
