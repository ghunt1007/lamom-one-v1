import { describe, it, expect } from 'vitest'
import { parseLeadPayload, normPhone, normSource, buildLeadFields, handleLeadWebhook, metaEvents, metaThreadId, verifyMetaSig, metaVerifyChallenge, handleMetaWebhook } from './leadIntake.js'
import { __resetInboxCache } from './inboxAuto.js'

async function sign(body, secret) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)))
  return 'sha256=' + [...sig].map(b => b.toString(16).padStart(2, '0')).join('')
}

describe('lead parsing', () => {
  it('phones and sources', () => {
    expect(normPhone('+66 81-234-5678')).toBe('0812345678')
    expect(normPhone('66812345678')).toBe('0812345678')
    expect(normPhone('081 234 5678')).toBe('0812345678')
    expect(normPhone('12345')).toBe('')
    expect(normSource('TikTok Lead')).toBe('tiktok')
    expect(normSource('fb')).toBe('facebook')
    expect(normSource('gmail')).toBe('email')
    expect(normSource('xyz')).toBe('other')
  })
  it('reads flat, Facebook field_data and TikTok-style payloads', () => {
    expect(parseLeadPayload({ name: 'สมชาย ใจดี', phone: '0812345678', model: 'S07' }, { source: 'tiktok' })).toMatchObject({ first: 'สมชาย', last: 'ใจดี', phone: '0812345678', model: 'S07', source: 'tiktok' })
    expect(parseLeadPayload({ fields: [{ name: 'full_name', values: ['Somsri K'] }, { name: 'phone_number', values: ['+66891112222'] }, { name: 'email', values: ['A@B.co'] }] })).toMatchObject({ first: 'Somsri', last: 'K', phone: '0891112222', email: 'a@b.co' })
    expect(parseLeadPayload({ lead: { user_info: [{ field_name: 'Phone', field_value: '0899999999' }, { field_name: 'Name', field_value: 'Ton' }] } })).toMatchObject({ first: 'Ton', phone: '0899999999' })
    expect(parseLeadPayload({ 'ชื่อ': 'แดง', 'เบอร์โทร': '0811111111', 'รุ่นที่สนใจ': 'Seal' }).model).toBe('Seal')
  })
  it('builds a customer with source, tags and account', () => {
    const f = buildLeadFields({ first: 'A', last: '', phone: '0812345678', email: '', lineId: '', model: 'S07', note: 'ขอราคา', source: 'tiktok', account: 'acc1' }, { now: '2026-11-14T00:00:00.000Z' })
    expect(f.source.stringValue).toBe('tiktok')
    expect(f.stage.stringValue).toBe('pp')
    expect(f.sourceAccountId.stringValue).toBe('acc1')
    expect(f.tags.arrayValue.values.map(v => v.stringValue)).toContain('TikTok')
    expect(f.notes.stringValue).toContain('สนใจ S07')
    expect(f.createdAt.timestampValue).toBe('2026-11-14T00:00:00.000Z')
  })
})

describe('lead webhook', () => {
  const env = { FIREBASE_PROJECT_ID: 'p', LEAD_WEBHOOK_KEY: 'k123' }
  const req = (body, q = 'key=k123&source=tiktok') => new Request(`https://w/lead/webhook?${q}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  it('rejects wrong key and empty payloads', async () => {
    expect((await handleLeadWebhook(req({ name: 'x' }, 'key=bad'), env, async () => 't')).status).toBe(401)
    expect((await handleLeadWebhook(req({ foo: 1 }), env, async () => 't')).status).toBe(400)
    expect((await handleLeadWebhook(req({ name: 'x' }), { FIREBASE_PROJECT_ID: 'p' }, async () => 't')).status).toBe(503)
  })
  it('creates a new customer, and a note instead of a duplicate', async () => {
    const calls = []
    let dup = false
    const fetch = async (url, init = {}) => {
      calls.push([String(url), init.method])
      if (String(url).endsWith(':runQuery')) return { ok: true, json: async () => (dup ? [{ document: { name: 'x/customers/c9' } }] : [{}]) }
      if (String(url).includes('/customers')) return { ok: true, status: 200, json: async () => ({ name: 'x/customers/new1' }) }
      if (String(url).includes('/customer_notes')) return { ok: true, json: async () => ({}) }
      return { ok: false }
    }
    const r = await handleLeadWebhook(req({ name: 'สมชาย', phone: '0812345678' }), env, async () => 't', { fetch })
    expect(r.body).toMatchObject({ ok: true, created: true, id: 'new1' })
    dup = true
    const r2 = await handleLeadWebhook(req({ name: 'สมชาย', phone: '081-234-5678' }), env, async () => 't', { fetch })
    expect(r2.body).toMatchObject({ ok: true, created: false, duplicate: true, id: 'c9' })
    expect(calls.some(c => c[0].includes('/customer_notes'))).toBe(true)
    const patch = calls.find(c => c[1] === 'PATCH' && c[0].includes('/customers/c9?'))
    expect(patch && patch[0]).toContain('updateMask.fieldPaths=reEnquiredAt')
    expect(patch[0]).toContain('currentDocument.exists=true')
  })
})

describe('meta webhook', () => {
  it('verify challenge', () => {
    expect(metaVerifyChallenge(new URL('https://w/meta/webhook?hub.mode=subscribe&hub.verify_token=abc&hub.challenge=42'), { META_VERIFY_TOKEN: 'abc' })).toBe('42')
    expect(metaVerifyChallenge(new URL('https://w/meta/webhook?hub.mode=subscribe&hub.verify_token=no&hub.challenge=42'), { META_VERIFY_TOKEN: 'abc' })).toBe(null)
  })
  it('parses messages, echoes and leadgen', () => {
    const ev = metaEvents({ object: 'page', entry: [{ id: '111', messaging: [{ sender: { id: '999' }, recipient: { id: '111' }, timestamp: 1, message: { mid: 'm1', text: 'สนใจครับ' } }, { sender: { id: '111' }, recipient: { id: '999' }, message: { is_echo: true, text: 'ตอบแล้ว' } }], changes: [{ field: 'leadgen', value: { leadgen_id: '555', page_id: '111' } }] }] })
    expect(ev.map(e => e.kind)).toEqual(['message', 'echo', 'leadgen'])
    expect(ev[0]).toMatchObject({ pageId: '111', userId: '999', platform: 'messenger', isText: true })
    expect(ev[1]).toMatchObject({ pageId: '111', userId: '999' })
    expect(metaThreadId('instagram', '111', '999')).toBe('ig_111__999')
  })
  it('signature check', async () => {
    const body = '{"a":1}'
    expect(await verifyMetaSig(body, await sign(body, 's'), 's')).toBe(true)
    expect(await verifyMetaSig(body, await sign(body, 'x'), 's')).toBe(false)
  })
  it('stores a Messenger chat, creates a lead and lets AI answer', async () => {
    __resetInboxCache()
    const state = { writes: [] }
    const fetch = async (url, init = {}) => {
      const u = String(url)
      const ok = b => ({ ok: true, status: 200, json: async () => b })
      if (u.includes('inbox_auto')) return ok({ name: 'x/inbox_auto', fields: { aiReply: { booleanValue: true }, autoLead: { booleanValue: true } } })
      if (u.startsWith('https://graph.facebook.com') && u.includes('/999?')) return ok({ name: 'Khun B' })
      if (u.includes('/me/messages')) { state.sent = JSON.parse(init.body); return ok({}) }
      if (u.includes('generativelanguage')) return ok({ candidates: [{ content: { parts: [{ text: 'สวัสดีค่ะ ขอเบอร์โทรได้ไหมคะ' }] } }] })
      if (u.endsWith(':runQuery')) return ok(String(init.body).includes('social_messages') ? [{ document: { name: 'x/m', fields: { direction: { stringValue: 'in' }, text: { stringValue: 'สนใจครับ' } } } }] : [])
      if (u.includes('/social_threads/') && !init.method) return ok({ name: 'x', fields: {} })
      if (u.includes('/sales_programs')) return ok({ documents: [] })
      state.writes.push([u.split('/documents/')[1]?.split('?')[0], init.method])
      return ok({ name: 'x/customers/fb_999' })
    }
    const body = JSON.stringify({ object: 'page', entry: [{ id: '111', messaging: [{ sender: { id: '999' }, recipient: { id: '111' }, timestamp: 1763000000000, message: { mid: 'm1', text: 'สนใจครับ' } }] }] })
    const req = new Request('https://w/meta/webhook', { method: 'POST', headers: { 'X-Hub-Signature-256': await sign(body, 'sec') }, body })
    const r = await handleMetaWebhook(req, { FIREBASE_PROJECT_ID: 'p', META_APP_SECRET: 'sec', GEMINI_API_KEY: 'g' }, async () => 't', { fetch, pages: async () => [{ id: '111', name: 'เพจทีม', token: 'pt', ig: null }] })
    expect(r.body).toMatchObject({ ok: true, saved: 1, leads: 1 })
    expect(state.writes.some(w => w[0] === 'customers')).toBe(true)
    expect(state.writes.some(w => w[0]?.startsWith('social_threads/fb_111__999'))).toBe(true)
    expect(state.sent.recipient.id).toBe('999')
    expect(state.sent.message.text).toContain('ขอเบอร์โทร')
  })
  it('rejects a bad signature', async () => {
    const req = new Request('https://w/meta/webhook', { method: 'POST', headers: { 'X-Hub-Signature-256': 'sha256=00' }, body: '{}' })
    expect((await handleMetaWebhook(req, { META_APP_SECRET: 'sec' }, async () => 't')).status).toBe(401)
  })
})

import { phoneFromText, fillPhoneFromChat } from './leadIntake.js'
describe('v1.0.1139 phone from chat', () => {
  it('finds Thai mobile numbers in free text', () => {
    expect(phoneFromText('สนใจครับ เบอร์ 081-234-5678 สมชาย')).toBe('0812345678')
    expect(phoneFromText('โทร 0912345678 ได้เลย')).toBe('0912345678')
    expect(phoneFromText('+66 81 234 5678')).toBe('0812345678')
    expect(phoneFromText('06 1234 5678')).toBe('0612345678')
    expect(phoneFromText('เบอร์ 0812345678 0898765432')).toBe('0812345678')
    for (const t of ['ราคา 1,234,567 บาท', 'ดาวน์ 0 บาท ผ่อน 84 งวด', 'เลขบัญชี 12081234567890', '02-123-4567', '']) expect(phoneFromText(t), t).toBe('')
  })
  const env = { FIREBASE_PROJECT_ID: 'p' }
  const fake = (doc) => {
    const calls = []
    const f = async (url, init = {}) => {
      calls.push({ url, method: init.method || 'GET', body: init.body })
      if (url.endsWith(':runQuery')) return { ok: true, json: async () => (doc ? [{ document: doc }] : [{}]) }
      return { ok: true, json: async () => ({}) }
    }
    return { f, calls }
  }
  it('fills the phone of the linked customer and leaves a note', async () => {
    const { f, calls } = fake({ name: 'projects/p/databases/(default)/documents/customers/c1', fields: { phone: { stringValue: '' } } })
    const r = await fillPhoneFromChat(env, 't', { field: 'lineUserId', value: 'U1', text: 'เบอร์ 0812345678 ค่ะ', channelLabel: 'LINE OA' }, f)
    expect(r).toEqual({ id: 'c1', phone: '0812345678', filled: true })
    const patch = calls.find(c => c.method === 'PATCH')
    expect(patch.url).toContain('customers/c1?updateMask.fieldPaths=phone')
    expect(JSON.parse(patch.body).fields.phone.stringValue).toBe('0812345678')
    expect(calls.some(c => c.url.endsWith('/customer_notes') && c.method === 'POST')).toBe(true)
  })
  it('never overwrites an existing phone and ignores unlinked chats', async () => {
    const a = fake({ name: 'x/customers/c2', fields: { phone: { stringValue: '0899999999' } } })
    expect((await fillPhoneFromChat(env, 't', { field: 'lineUserId', value: 'U2', text: '0812345678' }, a.f)).skipped).toBe('hasPhone')
    expect(a.calls.some(c => c.method === 'PATCH')).toBe(false)
    const b = fake(null)
    expect(await fillPhoneFromChat(env, 't', { field: 'lineUserId', value: 'U3', text: '0812345678' }, b.f)).toBe(null)
    expect(await fillPhoneFromChat(env, 't', { field: 'lineUserId', value: 'U3', text: 'สวัสดี' }, b.f)).toBe(null)
  })
})

import { lineBasicId, __resetLineIdCache, handleLeadForm, formRateOk, accountLeadInfo, __resetFormHits, cleanTestDrive, cleanTradeIn, tradeInNote, cleanRefCode, cleanUtm, ON_SITE_MAX } from './leadIntake.js'
import { beforeEach } from 'vitest'
describe('v1.0.1140 public lead form', () => {
  beforeEach(() => { __resetInboxCache(); __resetFormHits() })
  const env = { FIREBASE_PROJECT_ID: 'p' }
  const req = (body, ip = '1.1.1.1') => new Request('https://w/lead/form', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: typeof body === 'string' ? body : JSON.stringify(body) })
  const world = ({ on = true, account = null, dup = false } = {}) => {
    const calls = []
    const f = async (url, init = {}) => {
      calls.push({ url, method: init.method || 'GET', body: init.body })
      if (url.includes('system_integrations/inbox_auto')) return { ok: true, json: async () => ({ fields: { publicForm: { booleanValue: on } } }) }
      if (url.includes('/social_channels/')) return account ? { ok: true, json: async () => account } : { ok: false, status: 404, json: async () => ({}) }
      if (url.endsWith(':runQuery')) return { ok: true, json: async () => (dup ? [{ document: { name: 'x/customers/old1', fields: {} } }] : [{}]) }
      if (url.includes('/customers') && init.method === 'POST') return { ok: true, status: 200, json: async () => ({ name: 'x/customers/new1' }) }
      return { ok: true, json: async () => ({}) }
    }
    return { f, calls }
  }
  const created = calls => { const c = calls.find(x => /\/customers(\?|$)/.test(x.url) && x.method === 'POST'); return c ? JSON.parse(c.body).fields : null }

  it('creates a lead tied to the social account, assigned to a sales-level owner', async () => {
    const w = world({ account: { name: 'x/social_channels/acc1', fields: { platform: { stringValue: 'tiktok' }, level: { stringValue: 'sales' }, owner: { stringValue: 'เซลส์ หนึ่ง' }, name: { stringValue: 'TikTok พี่หนึ่ง' }, companyId: { stringValue: 'co1' } } } })
    const r = await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '081-234-5678', model: 'S07', note: 'ขอใบเสนอราคา', a: 'acc1' }), env, async () => 't', { fetch: w.f })
    expect(r).toEqual({ status: 200, body: { ok: true } })
    const f = created(w.calls)
    expect(f.firstName.stringValue).toBe('สมชาย'); expect(f.lastName.stringValue).toBe('ใจดี')
    expect(f.phone.stringValue).toBe('0812345678'); expect(f.source.stringValue).toBe('tiktok')
    expect(f.assignedTo.stringValue).toBe('เซลส์ หนึ่ง'); expect(f.sourceAccountId.stringValue).toBe('acc1')
    expect(f.companyId.stringValue).toBe('co1'); expect(f.sourceAccountLevel.stringValue).toBe('sales')
  })
  // (v1.0.1172) ลิงก์แนะนำเพื่อน ?ref=
  it('a referral link marks the lead as referred, with the code saved for the referrer page', async () => {
    const w = world()
    const r = await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', ref: 'ab-001<x>' }), env, async () => 't', { fetch: w.f })
    expect(r.status).toBe(200)
    const f = created(w.calls)
    expect(f.source.stringValue).toBe('referral'); expect(f.referralCode.stringValue).toBe('AB001X')
    expect(f.notes.stringValue).toContain('แนะนำโดยรหัส AB001X')
    expect(f.tags.arrayValue.values.map(v => v.stringValue)).toContain('แนะนำ AB001X')
  })
  // (v1.0.1179) QR ประจำบูธ ?ev=
  it('a booth QR tags the lead with the real event; unknown or deleted events are ignored', async () => {
    const evWorld = fields => {
      const w = world(), base = w.f
      w.f = async (url, init = {}) => url.includes('/marketing_events/') ? (fields ? { ok: true, json: async () => ({ fields }) } : { ok: false, status: 404, json: async () => ({}) }) : base(url, init)
      return w
    }
    const w = evWorld({ title: { stringValue: 'บูธเซ็นทรัล' }, companyId: { stringValue: 'co9' } })
    await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', ev: 'ev_1<x>' }), env, async () => 't', { fetch: w.f })
    const f = created(w.calls)
    expect(f.source.stringValue).toBe('event'); expect(f.eventId.stringValue).toBe('ev_1x')
    expect(f.eventName.stringValue).toBe('บูธเซ็นทรัล'); expect(f.companyId.stringValue).toBe('co9')
    expect(f.tags.arrayValue.values.map(v => v.stringValue)).toContain('บูธ บูธเซ็นทรัล')
    expect(f.notes.stringValue).toContain('📍 สแกน QR ที่บูธ บูธเซ็นทรัล')
    __resetFormHits()
    const w2 = evWorld(null)
    await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', ev: 'nope' }), env, async () => 't', { fetch: w2.f })
    expect(created(w2.calls).eventId).toBeUndefined(); expect(created(w2.calls).source.stringValue).toBe('website')
    __resetFormHits()
    const w3 = evWorld({ title: { stringValue: 'x' }, deleted: { booleanValue: true } })
    await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', ev: 'old' }), env, async () => 't', { fetch: w3.f })
    expect(created(w3.calls).eventId).toBeUndefined()
  })
  it('a showroom car QR becomes a walk-in lead with a "customer may be here now" note', async () => {
    const w = world()
    await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', model: 'Deepal S07', utm: { s: 'walk-in', m: 'qr', c: 'Deepal S07' } }), env, async () => 't', { fetch: w.f })
    const f = created(w.calls)
    expect(f.source.stringValue).toBe('walk-in'); expect(f.utmCampaign.stringValue).toBe('Deepal S07')
    expect(f.notes.stringValue).toContain('ลูกค้าอาจอยู่ในโชว์รูมตอนนี้')
  })
  it('rate limit: 5 per IP for normal links, but many people on one booth/showroom Wi-Fi can all send', async () => {
    const send = (body, ip) => { const w = world(); return handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', ...body }, ip), env, async () => 't', { fetch: w.f, now: 1000 }) }
    for (let i = 0; i < 5; i++) expect((await send({}, '5.5.5.5')).status).toBe(200)
    expect((await send({}, '5.5.5.5')).status).toBe(429)
    __resetFormHits()
    for (let i = 0; i < 12; i++) expect((await send({ utm: { s: 'walk-in', m: 'qr', c: 'S07' } }, '6.6.6.6')).status).toBe(200)
    __resetFormHits()
    for (let i = 0; i < ON_SITE_MAX; i++) await send({ utm: { s: 'walk-in', m: 'qr', c: 'S07' } }, '7.7.7.7')
    expect((await send({ utm: { s: 'walk-in', m: 'qr', c: 'S07' } }, '7.7.7.7')).status).toBe(429)
  })
  it('after sending, offers the shop LINE OA (basicId from LINE, cached; nothing without a token)', async () => {
    __resetLineIdCache()
    const w = world(), base = w.f
    let infoCalls = 0
    w.f = async (url, init = {}) => url === 'https://api.line.me/v2/bot/info' ? (infoCalls++, { ok: true, json: async () => ({ basicId: '@lamom' }) }) : base(url, init)
    const r = await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678' }), { ...env, LINE_CHANNEL_ACCESS_TOKEN: 'x' }, async () => 't', { fetch: w.f })
    expect(r.body).toEqual({ ok: true, line: '@lamom' })
    expect(await lineBasicId({ LINE_CHANNEL_ACCESS_TOKEN: 'x' }, w.f)).toBe('@lamom'); expect(infoCalls).toBe(1)
    expect(await lineBasicId({}, w.f)).toBe('')
    __resetLineIdCache()
    expect(await lineBasicId({ LINE_CHANNEL_ACCESS_TOKEN: 'x' }, async () => ({ ok: true, json: async () => ({ basicId: '<script>' }) }))).toBe('')
  })
  it('a referral lead names the referrer when the code is known (v1.0.1187)', async () => {
    const w = world(), base = w.f
    w.f = async (url, init = {}) => (url.endsWith(':runQuery') && String(init.body).includes('"referrers"')) ? { ok: true, json: async () => [{ document: { name: 'x/referrers/r1', fields: { name: { stringValue: 'คุณเอ ลูกค้าเก่า' }, code: { stringValue: 'RAB12' }, companyId: { stringValue: 'co5' } } } }] } : base(url, init)
    await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', ref: 'RAB12' }), env, async () => 't', { fetch: w.f })
    const f = created(w.calls)
    expect(f.notes.stringValue).toContain('แนะนำโดย คุณเอ ลูกค้าเก่า (รหัส RAB12)'); expect(f.companyId.stringValue).toBe('co5')
  })
  it('a salesperson name-card QR assigns the lead to that active user only (v1.0.1188)', async () => {
    const run = async (userFields, uid = 'u1') => {
      __resetFormHits()
      const w = world(), base = w.f
      w.f = async (url, init = {}) => url.includes('/users/') ? (userFields ? { ok: true, json: async () => ({ fields: userFields }) } : { ok: false, status: 404, json: async () => ({}) }) : base(url, init)
      await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', s: uid, utm: { s: 'walk-in', m: 'namecard', c: 'นภา' } }), env, async () => 't', { fetch: w.f })
      return created(w.calls)
    }
    const f = await run({ displayName: { stringValue: 'นภา' }, role: { stringValue: 'sales' }, companyId: { stringValue: 'co2' } })
    expect(f.assignedTo.stringValue).toBe('นภา'); expect(f.companyId.stringValue).toBe('co2'); expect(f.source.stringValue).toBe('walk-in')
    expect(f.notes.stringValue).toContain('📇 ฝากชื่อผ่าน QR นามบัตรของ นภา')
    expect((await run({ displayName: { stringValue: 'นภา' }, role: { stringValue: 'sales' }, active: { booleanValue: false } })).assignedTo?.stringValue || '').toBe('')
    expect((await run({ displayName: { stringValue: 'ใหม่' }, role: { stringValue: 'pending' } })).assignedTo?.stringValue || '').toBe('')
    expect((await run(null)).assignedTo?.stringValue || '').toBe('')
  })
  it('UTM from an ad link is stored and sets the source', async () => {
    const w = world()
    await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', utm: { s: 'Facebook', m: 'paid', c: 'nov_promo<b>' } }), env, async () => 't', { fetch: w.f })
    const f = created(w.calls)
    expect(f.source.stringValue).toBe('facebook'); expect(f.utmSource.stringValue).toBe('facebook')
    expect(f.utmCampaign.stringValue).toBe('nov_promob'); expect(f.utmMedium.stringValue).toBe('paid')
    expect(cleanUtm({})).toBeNull()
  })
  it('cleanRefCode keeps letters/digits only, max 20', () => {
    expect(cleanRefCode(' sm-ch 001 ')).toBe('SMCH001'); expect(cleanRefCode('x'.repeat(30)).length).toBe(20); expect(cleanRefCode(null)).toBe('')
  })
  // (v1.0.1145) ขอนัดทดลองขับจากฟอร์ม
  const NOW = Date.parse('2026-11-14T08:00:00Z') // 15:00 เวลาไทย
  it('a test-drive request books the shared test-drive table, notes the lead and alerts', async () => {
    const w = world()
    const told = []
    const r = await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', model: 'S07', note: 'โทรช่วงเย็น', td: true, tdDate: '2026-11-20', tdTime: '10:00' }), env, async () => 't', { fetch: w.f, now: NOW, onLead: async (l, res) => told.push([l.note, res.id]) })
    expect(r.status).toBe(200)
    expect(created(w.calls).notes.stringValue).toContain('ขอนัดทดลองขับ 20/11/2026 10:00')
    const td = w.calls.find(x => x.url.endsWith('/test_drives') && x.method === 'POST')
    const f = JSON.parse(td.body).fields
    expect(f).toMatchObject({ date: { stringValue: '2026-11-20' }, time: { stringValue: '10:00' }, status: { stringValue: 'scheduled' }, customerId: { stringValue: 'new1' }, phone: { stringValue: '0812345678' }, model: { stringValue: 'S07' } })
    expect(told).toEqual([['ขอนัดทดลองขับ 20/11/2026 10:00 · โทรช่วงเย็น', 'new1']])
  })
  it('a returning customer\'s test drive goes to their current owner (v1.0.1212)', async () => {
    const w = world(), base = w.f
    w.f = async (url, init = {}) => String(url).endsWith(':runQuery') && String(init.body || '').includes('"phone"')
      ? { ok: true, json: async () => [{ document: { name: 'x/customers/old1', fields: { assignedTo: { stringValue: 'เซลส์บี' } } } }] }
      : base(url, init)
    await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', td: true, tdDate: '2026-11-20', tdTime: '10:00' }), env, async () => 't', { fetch: w.f, now: NOW })
    const td = w.calls.find(x => x.url.endsWith('/test_drives') && x.method === 'POST')
    expect(JSON.parse(td.body).fields).toMatchObject({ staff: { stringValue: 'เซลส์บี' }, customerId: { stringValue: 'old1' } })
  })
  it('without the tick no test drive is booked; a bad date is refused before anything is saved', async () => {
    const w = world()
    await handleLeadForm(req({ name: 'มานี', phone: '0912345678', tdDate: '2026-11-20', tdTime: '10:00' }), env, async () => 't', { fetch: w.f, now: NOW })
    expect(w.calls.some(x => x.url.endsWith('/test_drives'))).toBe(false)
    const w2 = world()
    const r = await handleLeadForm(req({ name: 'มานี', phone: '0912345678', td: true, tdDate: '2026-11-13', tdTime: '10:00' }), env, async () => 't', { fetch: w2.f, now: NOW })
    expect(r.status).toBe(400); expect(w2.calls.length).toBe(0)
  })
  // (v1.0.3329) รถเก่าที่จะเทิร์น กรอกเองในฟอร์ม
  it('a trade-in on the form creates a trade_ins row waiting for appraisal and notes the lead', async () => {
    const w = world()
    const told = []
    const r = await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', model: 'S07', ti: true, tiCar: 'Honda City', tiYear: '2562', tiKm: '60,000', tiLoan: true }), env, async () => 't', { fetch: w.f, now: NOW, onLead: async l => told.push(l.note) })
    expect(r.status).toBe(200)
    expect(told[0]).toBe('มีรถเทิร์น Honda City ปี 2019 60,000 กม. (ยังผ่อนไม่หมด)')
    const t = w.calls.find(x => x.url.endsWith('/trade_ins') && x.method === 'POST')
    const f = JSON.parse(t.body).fields
    expect(f).toMatchObject({ customer: { stringValue: 'สมชาย ใจดี' }, customerId: { stringValue: 'new1' }, oldCar: { stringValue: 'Honda City 2019' }, mileage: { integerValue: '60000' }, status: { stringValue: 'appraisal' }, newCar: { stringValue: 'S07' }, via: { stringValue: 'lead-form' }, stillFinanced: { booleanValue: true }, date: { stringValue: '2026-11-14' } })
  })
  it('trade-in ticked without a car is refused; unticked makes no row', async () => {
    const w = world()
    const r = await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', ti: true, tiCar: ' ' }), env, async () => 't', { fetch: w.f, now: NOW })
    expect(r.status).toBe(400); expect(r.body.error).toContain('รุ่นรถคันเก่า')
    const w2 = world()
    await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678', tiCar: 'City' }), env, async () => 't', { fetch: w2.f, now: NOW })
    expect(w2.calls.some(x => x.url.endsWith('/trade_ins'))).toBe(false)
  })
  it('cleanTradeIn drops bad year/km instead of guessing', () => {
    expect(cleanTradeIn({ ti: true, tiCar: 'Vios', tiYear: '1890', tiKm: 'abc' }, NOW)).toEqual({ car: 'Vios', year: 0, km: 0, owing: false })
    expect(cleanTradeIn({ ti: 'true', tiCar: '<b>Jazz</b>', tiYear: '2028' }, NOW).year).toBe(0)
    expect(tradeInNote(cleanTradeIn({ ti: true, tiCar: 'Jazz', tiYear: '2015' }, NOW))).toBe('มีรถเทิร์น Jazz ปี 2015')
    expect(cleanTradeIn({}, NOW)).toBeNull()
  })
  it('cleanTestDrive accepts today in Thai time and rejects the past, far future, odd hours and nonsense', () => {
    expect(cleanTestDrive({}, NOW)).toBe(null)
    expect(cleanTestDrive({ td: true, tdDate: '2026-11-14', tdTime: '16:00' }, NOW)).toEqual({ date: '2026-11-14', time: '16:00', label: '14/11/2026 16:00' })
    // 18:30 UTC ของวันที่ 14 = 01:30 เวลาไทยของวันที่ 15 → วันที่ 14 ถือว่าผ่านไปแล้ว
    expect(cleanTestDrive({ td: true, tdDate: '2026-11-14', tdTime: '10:00' }, Date.parse('2026-11-14T18:30:00Z')).error).toContain('ผ่านไปแล้ว')
    expect(cleanTestDrive({ td: true, tdDate: '2027-03-01', tdTime: '10:00' }, NOW).error).toContain('60 วัน')
    expect(cleanTestDrive({ td: true, tdDate: '2026-11-20', tdTime: '22:00' }, NOW).error).toContain('08:00')
    expect(cleanTestDrive({ td: true, tdDate: '2026-02-31', tdTime: '10:00' }, NOW).error).toBeTruthy()
    expect(cleanTestDrive({ td: true, tdDate: '', tdTime: '' }, NOW).error).toBeTruthy()
  })
  it('team accounts and unknown accounts do not assign anyone', async () => {
    expect(accountLeadInfo({ name: 'x/social_channels/a', fields: { platform: { stringValue: 'facebook' }, level: { stringValue: 'team' }, owner: { stringValue: 'แอดมิน' } } }).assignedTo).toBe('')
    expect(accountLeadInfo({ name: 'x/a', fields: { deleted: { booleanValue: true } } })).toBe(null)
    const w = world()
    await handleLeadForm(req({ name: 'มานี', phone: '0912345678', a: 'nope' }), env, async () => 't', { fetch: w.f })
    const f = created(w.calls)
    expect(f.source.stringValue).toBe('website'); expect(f.assignedTo.stringValue).toBe(''); expect(f.sourceAccountId).toBeUndefined()
  })
  it('is closed unless the owner switched it on', async () => {
    const w = world({ on: false })
    const r = await handleLeadForm(req({ name: 'มานี', phone: '0912345678' }), env, async () => 't', { fetch: w.f })
    expect(r.status).toBe(403); expect(created(w.calls)).toBe(null)
  })
  it('rejects bad input, traps bots, and never reveals duplicates', async () => {
    const w = world()
    expect((await handleLeadForm(req({ name: 'ก', phone: '0912345678' }), env, async () => 't', { fetch: w.f })).status).toBe(400)
    expect((await handleLeadForm(req({ name: 'มานี', phone: '02-123-4567' }), env, async () => 't', { fetch: w.f })).status).toBe(400)
    expect((await handleLeadForm(req('not json'), env, async () => 't', { fetch: w.f })).status).toBe(400)
    expect((await handleLeadForm(req('x'.repeat(6000)), env, async () => 't', { fetch: w.f })).status).toBe(413)
    expect(await handleLeadForm(req({ name: 'bot', phone: '0912345678', website: 'http://spam' }), env, async () => 't', { fetch: w.f })).toEqual({ status: 200, body: { ok: true } })
    expect(w.calls.length).toBe(0)
    const d = world({ dup: true })
    expect(await handleLeadForm(req({ name: '<b>มานี</b>', phone: '0912345678' }), env, async () => 't', { fetch: d.f })).toEqual({ status: 200, body: { ok: true } })
    expect(created(d.calls)).toBe(null)
    expect(d.calls.some(c => c.url.endsWith('/customer_notes'))).toBe(true)
  })
  it('limits submissions per IP', async () => {
    for (let i = 0; i < 5; i++) expect(formRateOk('9.9.9.9', 1000 + i)).toBe(true)
    expect(formRateOk('9.9.9.9', 2000)).toBe(false)
    expect(formRateOk('8.8.8.8', 2000)).toBe(true)
    expect(formRateOk('9.9.9.9', 1000 + 11 * 60_000)).toBe(true)
    const w = world()
    const r = await handleLeadForm(req({ name: 'มานี', phone: '0912345678' }, '9.9.9.9'), env, async () => 't', { fetch: w.f, now: 1000 + 11 * 60_000 + 5 })
    expect(r.status).toBe(200)
  })
})

import { fbAdExtra } from './leadIntake.js'
describe('fbAdExtra', () => {
  it('keeps campaign and ad as fields', () => {
    expect(fbAdExtra({ campaign_id: '120211', campaign_name: 'S05 พ.ย.', ad_id: '99', ad_name: 'รูป 1' })).toEqual({ fbCampaignId: '120211', fbCampaignName: 'S05 พ.ย.', fbAdId: '99', fbAdName: 'รูป 1' })
  })
  it('falls back to the webhook ad id and skips blanks', () => {
    expect(fbAdExtra({}, { adId: '77' })).toEqual({ fbAdId: '77' })
    expect(fbAdExtra()).toEqual({})
  })
})

import { pickShopPhone, shopPhone, __resetShopPhoneCache } from './leadIntake.js'
describe('v1.0.1191 showroom phone on the lead form', () => {
  const env = { FIREBASE_PROJECT_ID: 'p' }
  const req = body => new Request('https://w/lead/form', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '9.9.9.9' }, body: JSON.stringify(body) })
  const fetchWith = ({ on = true, phone = '02-123-4567', ok = true } = {}) => async (url, init = {}) => {
    if (url.includes('system_integrations/inbox_auto')) return { ok: true, json: async () => ({ fields: { publicForm: { booleanValue: on } } }) }
    if (url.includes('/company_profile')) return ok ? { ok: true, json: async () => ({ documents: [{ fields: { phone: { stringValue: phone } } }] }) } : { ok: false, status: 500, json: async () => ({}) }
    if (url.endsWith(':runQuery')) return { ok: true, json: async () => [{}] }
    if (url.includes('/customers') && init.method === 'POST') return { ok: true, status: 200, json: async () => ({ name: 'x/customers/n1' }) }
    return { ok: true, json: async () => ({}) }
  }
  beforeEach(() => { __resetInboxCache(); __resetFormHits(); __resetShopPhoneCache() })
  it('reads the first usable number from free text', () => {
    expect(pickShopPhone('02-123-4567, 081-234-5678')).toBe('021234567')
    expect(pickShopPhone('โทร 081 234 5678')).toBe('0812345678')
    expect(pickShopPhone('+66 81 234 5678')).toBe('0812345678')
    expect(pickShopPhone('')).toBe(''); expect(pickShopPhone('1234')).toBe(''); expect(pickShopPhone('<b>')).toBe('')
  })
  it('a closed form gives the customer the showroom number to call', async () => {
    const r = await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678' }), env, async () => 't', { fetch: fetchWith({ on: false }) })
    expect(r.status).toBe(403); expect(r.body.tel).toBe('021234567'); expect(r.body.error).toContain('ติดต่อพนักงานโดยตรง')
  })
  it('after sending, the number is offered too; no number in company settings = no button', async () => {
    const r = await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678' }), env, async () => 't', { fetch: fetchWith() })
    expect(r.body).toEqual({ ok: true, tel: '021234567' })
    __resetShopPhoneCache(); __resetFormHits()
    const r2 = await handleLeadForm(req({ name: 'สมชาย ใจดี', phone: '0812345678' }), env, async () => 't', { fetch: fetchWith({ phone: '' }) })
    expect(r2.body).toEqual({ ok: true })
  })
  it('caches for 6 hours but does not remember a failed read', async () => {
    let n = 0
    const f = fetchWith(), g = async (u, i) => (n++, f(u, i))
    expect(await shopPhone(env, 't', g, 1000)).toBe('021234567'); expect(await shopPhone(env, 't', g, 2000)).toBe('021234567'); expect(n).toBe(1)
    __resetShopPhoneCache()
    expect(await shopPhone(env, 't', fetchWith({ ok: false }), 1000)).toBe('')
    expect(await shopPhone(env, 't', fetchWith(), 1500)).toBe('021234567')
  })
})

import { handleLeadInfo, showroomModels, __resetModelsCache } from './leadIntake.js'
describe('v1.0.1193 GET /lead/info', () => {
  const env = { FIREBASE_PROJECT_ID: 'p' }
  const fx = ({ on = true, fields = { nameTh: { stringValue: 'บริษัท <b>ทดสอบ</b> จำกัด' }, phone: { stringValue: '02-123-4567' } } } = {}) => async url => {
    if (url.includes('system_integrations/inbox_auto')) return { ok: true, json: async () => ({ fields: { publicForm: { booleanValue: on } } }) }
    if (url.includes('/company_profile')) return { ok: true, json: async () => ({ documents: [{ fields }] }) }
    return { ok: true, json: async () => ({}) }
  }
  beforeEach(() => { __resetInboxCache(); __resetShopPhoneCache(); __resetModelsCache() })
  it('adds map when address exists (v1.0.2614)', async () => {
    const r = await handleLeadInfo(env, async () => 't', { fetch: fx({ fields: { nameTh: { stringValue: 'โชว์รูม' }, address: { stringValue: '99/1 ถ.บางบัวทอง นนทบุรี' } } }) })
    expect(r.body.map).toContain('https://www.google.com/maps/search/?api=1&query=')
  })
  it('adds shop rating when ≥5 (v1.0.2603)', async () => {
    const r = await handleLeadInfo(env, async () => 't', { fetch: fx(), shopRating: async () => ({ avg: 4.6, n: 8 }) })
    expect(r.body.rating).toEqual({ avg: 4.6, n: 8 })
    __resetInboxCache(); __resetShopPhoneCache()
    expect((await handleLeadInfo(env, async () => 't', { fetch: fx(), shopRating: async () => ({ avg: 5, n: 3 }) })).body.rating).toBeUndefined()
  })
  it('tells the page whether the form is open, with the shop name (cleaned) and phone', async () => {
    expect(await handleLeadInfo(env, async () => 't', { fetch: fx() })).toEqual({ status: 200, body: { ok: true, open: true, shop: 'บริษัท b ทดสอบ /b จำกัด', tel: '021234567' } })
    __resetInboxCache(); __resetShopPhoneCache()
    expect(await handleLeadInfo(env, async () => 't', { fetch: fx({ on: false, fields: {} }) })).toEqual({ status: 200, body: { ok: true, open: false } })
  })
  it('no token → 503 without details', async () => {
    expect(await handleLeadInfo(env, async () => null, { fetch: fx() })).toEqual({ status: 503, body: { ok: false } })
  })
})

describe('v1.0.1202 showroom models for the form', () => {
  it('featured first, deduped, cleaned, deleted skipped, cached', async () => {
    __resetModelsCache()
    let n = 0
    const f = async url => { n++; return url.includes('/digital_showroom') ? { ok: true, json: async () => ({ documents: [
      { fields: { model: { stringValue: 'Seal' } } }, { fields: { model: { stringValue: 'S07<x>' }, featured: { booleanValue: true } } },
      { fields: { model: { stringValue: 'seal' } } }, { fields: { model: { stringValue: 'Old' }, deleted: { booleanValue: true } } },
    ] }) } : { ok: false } }
    expect(await showroomModels({ FIREBASE_PROJECT_ID: 'p' }, 't', f, 1000)).toEqual(['S07 x', 'Seal'])
    expect(await showroomModels({ FIREBASE_PROJECT_ID: 'p' }, 't', f, 2000)).toEqual(['S07 x', 'Seal']); expect(n).toBe(1)
  })
})

import { boothRouting, readEventTag } from './leadIntake.js'
describe('v1.0.1203 booth QR leads go to who is on shift today', () => {
  it('reads today\'s shift (Bangkok date) from the event', async () => {
    const f = async () => ({ ok: true, json: async () => ({ fields: { title: { stringValue: 'บูธ A' }, shifts: { mapValue: { fields: {
      '2026-11-16': { arrayValue: { values: [{ stringValue: 'นภา' }, { stringValue: 'ต้น' }, { stringValue: 'นภา' }] } },
      '2026-11-15': { arrayValue: { values: [{ stringValue: 'เมื่อวาน' }] } },
    } } } } }) })
    // 2026-11-15T18:00Z = 01:00 วันที่ 16 เวลาไทย
    expect((await readEventTag({ FIREBASE_PROJECT_ID: 'p' }, 't', 'e1', f, Date.parse('2026-11-15T18:00:00Z'))).onShift).toEqual(['นภา', 'ต้น'])
  })
  it('one on shift → assigned; several → everyone notified with a note; existing owner kept', () => {
    expect(boothRouting({ note: '' }, { onShift: ['นภา'] }).assignedTo).toBe('นภา')
    const r = boothRouting({ note: 'x' }, { onShift: ['นภา', 'ต้น'] })
    expect(r.assignedTo).toBeUndefined(); expect(r.alsoNotify).toEqual(['นภา', 'ต้น']); expect(r.note).toBe('👥 เวรบูธวันนี้: นภา, ต้น — ใครว่างกดรับลีดนี้ · x')
    expect(boothRouting({ assignedTo: 'เอ' }, { onShift: ['นภา'] }).assignedTo).toBe('เอ')
    expect(boothRouting({ note: '' }, null)).toEqual({ note: '' })
  })
})

describe('returning customer alert goes to the existing owner (v1.0.1212)', () => {
  it('passes the current owner to onLead and keeps the QR owner as alsoNotify', async () => {
    const env = { FIREBASE_PROJECT_ID: 'p', LEAD_WEBHOOK_KEY: 'k123' }
    const fetch = async (url) => {
      if (String(url).endsWith(':runQuery')) return { ok: true, json: async () => [{ document: { name: 'x/customers/c9', fields: { assignedTo: { stringValue: 'เซลส์บี' } } } }] }
      return { ok: true, status: 200, json: async () => ({}) }
    }
    const seen = []
    const req = new Request('https://w/lead/webhook?key=k123&source=tiktok', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'สมชาย', phone: '0812345678', owner: 'เซลส์เอ' }) })
    const r = await handleLeadWebhook(req, env, async () => 't', { fetch, onLead: (lead, res) => seen.push({ lead, res }) })
    expect(r.body).toMatchObject({ duplicate: true, id: 'c9' })
    expect(seen[0].lead.assignedTo).toBe('เซลส์บี')
    expect(seen[0].res.owner).toBe('เซลส์บี')
  })
})

import { closedDays, __resetClosedCache, handleLeadForm as handleLeadForm2445 } from './leadIntake.js'
describe('v1.0.2445 showroom closed days on the lead form', () => {
  const env = { FIREBASE_PROJECT_ID: 'p' }
  const now = Date.parse('2026-12-29T03:00:00Z') // 29/12 10:00 ไทย
  const hol = (date, open, extra = {}) => ({ fields: { date: { stringValue: date }, showroomOpen: { booleanValue: open }, name: { stringValue: 'x' }, ...extra } })
  const docs = [hol('2026-12-31', false), hol('2027-01-01', false), hol('2027-01-01', false), hol('2027-01-02', true), hol('2026-12-20', false), hol('2027-06-01', false), hol('2027-01-03', false, { deleted: { booleanValue: true } })]
  const fx = () => async url => {
    if (url.includes('/holidays')) return { ok: true, json: async () => ({ documents: docs }) }
    if (url.includes('system_integrations/inbox_auto')) return { ok: true, json: async () => ({ fields: { publicForm: { booleanValue: true } } }) }
    return { ok: true, json: async () => ({}) }
  }
  beforeEach(() => { __resetClosedCache(); __resetInboxCache() })
  it('lists only closed, not deleted, upcoming (≤60 days) dates, deduped and sorted', async () => {
    expect(await closedDays(env, 't', fx(), now)).toEqual(['2026-12-31', '2027-01-01'])
  })
  it('unreadable → [] and not cached', async () => {
    expect(await closedDays(env, 't', async () => ({ ok: false }), now)).toEqual([])
    expect(await closedDays(env, 't', fx(), now)).toEqual(['2026-12-31', '2027-01-01'])
  })
  it('/lead/info carries the closed dates', async () => {
    const r = await handleLeadInfo(env, async () => 't', { fetch: fx(), now })
    expect(r.body.closed).toEqual(['2026-12-31', '2027-01-01'])
  })
  it('the form refuses a test drive on a closed day', async () => {
    const req = body => ({ text: async () => JSON.stringify(body), headers: { get: () => '9.9.9.' + Math.floor(Math.random() * 200) } })
    const r = await handleLeadForm2445(req({ name: 'สมชาย ทดสอบ', phone: '0812345678', td: true, tdDate: '2027-01-01', tdTime: '10:00' }), env, async () => 't', { fetch: fx(), now })
    expect(r.status).toBe(400)
    expect(r.body.error).toContain('โชว์รูมปิดวันที่ 01/01/2027')
  })
})
