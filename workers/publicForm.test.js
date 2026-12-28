import { describe, it, expect } from 'vitest'
import { handleFormView, handleFormReply } from './publicForm.js'
import { cleanFields, checkAnswers, canLead, formSummary, formTable, toCsv, TEMPLATES } from '../src/utils/publicForm.js'

const S = s => ({ stringValue: s }), B = b => ({ booleanValue: b })
const field = (id, type, label, required, options) => ({ mapValue: { fields: { id: S(id), type: S(type), label: S(label), required: B(!!required), ...(options ? { options: { arrayValue: { values: options.map(S) } } } : {}) } } })
const FORM = { name: S('งานเปิดตัว'), active: B(true), asLead: B(true), fields: { arrayValue: { values: [field('a', 'text', 'ชื่อ', 1), field('b', 'phone', 'เบอร์มือถือ', 1), field('c', 'radio', 'มากี่คน', 0, ['1', '2']), field('d', 'file', 'แนบไฟล์', 1)] } } }
const world = (form = FORM) => {
  const posts = []
  const f = async (url, init = {}) => {
    const ok = b => ({ ok: true, status: 200, json: async () => b })
    if (/\/forms\//.test(url)) return form ? ok({ fields: form }) : { ok: false, status: 404, json: async () => ({}) }
    if (/runQuery/.test(url)) return ok([])
    if (init.method === 'POST') { posts.push([url.split('/documents/')[1], JSON.parse(init.body).fields]); return ok({ name: 'x/customers/cu9' }) }
    return ok({})
  }
  return { f, posts }
}
const env = { FIREBASE_PROJECT_ID: 'p' }, tok = async () => 't'
const post = (body, ip = '1') => new Request('https://x/form/reply', { method: 'POST', headers: { 'CF-Connecting-IP': ip }, body: JSON.stringify(body) })

describe('ฟอร์มที่ลูกค้ากรอกจากลิงก์', () => {
  it('เปิดดู: ได้เฉพาะช่องที่ใช้ได้ ปิดหรือลบแล้วเปิดไม่ได้', async () => {
    const r = await handleFormView(new URL('https://x/form/view?id=abcdef12'), tok, env, { fetch: world().f })
    expect(r.status).toBe(200); expect(r.body.fields.map(f => f.type)).toEqual(['text', 'phone', 'radio'])
    for (const f of [null, { ...FORM, active: B(false) }, { ...FORM, deleted: B(true) }]) expect((await handleFormView(new URL('https://x/form/view?id=abcdef12'), tok, env, { fetch: world(f).f })).status).toBe(404)
    expect((await handleFormView(new URL('https://x/form/view?id=../users'), tok, env, { fetch: world().f })).status).toBe(404)
  })
  it('ส่ง: เก็บคำตอบ เข้ารายชื่อลูกค้า และแจ้งเตือน', async () => {
    const w = world(), told = []
    const r = await handleFormReply(post({ id: 'abcdef12', answers: { a: 'สมหญิง ใจดี', b: '081-222-3333', c: '2', zz: 'แอบใส่' } }), tok, env, { fetch: w.f, onLead: l => told.push(l.note) })
    expect(r).toEqual({ status: 200, body: { ok: true } })
    const cust = w.posts.find(p => p[0].startsWith('customers')), res = w.posts.find(p => p[0].startsWith('form_responses'))
    expect(cust[1].phone.stringValue).toBe('0812223333'); expect(res[1].customerId.stringValue).toBe('cu9'); expect(res[1].answers.arrayValue.values.length).toBe(3); expect(res[1].createdAt.timestampValue).toBeTruthy(); expect(told[0]).toContain('มากี่คน: 2')
  })
  it('ตอบไม่ครบหรือเป็นบอต ไม่บันทึก', async () => {
    const w = world()
    expect((await handleFormReply(post({ id: 'abcdef12', answers: { a: 'ก' } }, '2'), tok, env, { fetch: w.f })).body).toMatchObject({ ok: false, field: 'b' })
    expect((await handleFormReply(post({ id: 'abcdef12', website: 'x' }, '2'), tok, env, { fetch: w.f })).status).toBe(200); expect(w.posts).toEqual([])
  })
})
describe('ช่องและสรุป', () => {
  it('ฟอร์มเก่าที่เก็บเป็นชื่อช่องยังใช้ได้', () => expect(cleanFields(['ชื่อ', 'เบอร์', 'หมายเหตุ']).map(f => [f.label, f.required])).toEqual([['ชื่อ', true], ['เบอร์', true], ['หมายเหตุ', false]]))
  it('ตัวเลือกนอกรายการไม่รับ', () => expect(checkAnswers([{ id: 'c', type: 'radio', label: 'x', options: ['1'] }], { c: '9' }).error).toBeTruthy())
  it('แม่แบบใช้ได้จริง', () => { for (const t of TEMPLATES) { expect(cleanFields(t.fields).length).toBe(t.fields.length); if (t.asLead) expect(canLead(t.fields)).toBe(true) } })
  it('สรุปและส่งออก', () => {
    const f = [{ id: 'r', type: 'rating', label: 'คะแนน' }, { id: 'c', type: 'checkbox', label: 'ชอบ', options: ['ก', 'ข'] }], rs = [{ answers: [{ id: 'r', type: 'rating', value: '5' }, { id: 'c', value: ['ก', 'ข'] }] }, { answers: [{ id: 'r', type: 'rating', value: '4' }, { id: 'old', label: 'ช่องเก่า', value: '=1+1' }] }]
    const s = formSummary(f, rs); expect(s[0].avg).toBe(4.5); expect(s[1].counts.map(c => c.n)).toEqual([1, 1])
    const t = formTable(f, rs, () => 'd'); expect(t[0]).toEqual(['วันที่ตอบ', 'คะแนน', 'ชอบ', 'ช่องเก่า']); expect(toCsv(t)).toContain(`"'=1+1"`)
  })
})
