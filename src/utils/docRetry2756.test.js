import { describe, it, expect, vi } from 'vitest'
import { parseDocReply, withAiRetry, isTransientAi } from './docReader.js'
import { aiErrorText } from './ai.js'
import { askGeminiDoc } from '../../workers/lineDoc.js'
vi.mock('../core/firebase.js', () => ({ auth: {}, db: {} }))

describe('AI ตอบไม่ได้จริง ≠ อ่านสำเร็จ (v1.0.2756)', () => {
  it.each(['', '{}', 'ขออภัย อ่านไม่ได้', '[1,2]', '{"category":"customer_doc","customer":null,"keyPoints":null}', '{"category":"other","programs":[]}'])('unread: %s', t => {
    const r = parseDocReply(t); expect(r.unread).toBe(true); expect(r.partial).toBeUndefined()
  })
  it('real content is not unread, truncated stays partial', () => {
    expect(parseDocReply('{"category":"other","summary":"ประกาศวันหยุด"}').unread).toBeUndefined()
    const cut = parseDocReply('{"category":"other","title":"ก","keyPoints":["a","b')
    expect(cut.partial).toBe(true); expect(cut.unread).toBeUndefined()
  })
  it('objects never print as [object Object]', () => expect(parseDocReply('{"category":"other","title":"ก","summary":{"a":1}}').summary).toBe(''))
})
describe('ลองใหม่เองเมื่อสะดุดชั่วคราว', () => {
  it('retries transient only, up to 2 more times', async () => {
    let n = 0; const again = []
    expect(await withAiRetry(async () => { if (++n < 3) throw new Error('Failed to fetch'); return 'ok' }, { waits: [1, 1], onWait: k => again.push(k) })).toBe('ok')
    expect(again).toEqual([1, 2])
    n = 0; await expect(withAiRetry(async () => { n++; throw new Error('ไฟล์ใหญ่เกินไป') }, { waits: [1, 1] })).rejects.toThrow('ใหญ่'); expect(n).toBe(1)
    n = 0; await expect(withAiRetry(async () => { n++; throw Object.assign(new Error('boom'), { status: 500 }) }, { waits: [1, 1] })).rejects.toThrow('boom'); expect(n).toBe(3)
  })
  it('rate limit waits longer, then continues', async () => {
    let n = 0; const got = []
    expect(await withAiRetry(async () => { if (++n < 2) throw Object.assign(new Error('เรียกใช้ AI บ่อยเกินไป — จำกัด 30 ครั้ง/นาที'), { status: 429 }); return 'ok' }, { waits: [9e5, 9e5], busyWaits: [1, 1], onWait: (k, busy) => got.push([k, busy]) })).toBe('ok')
    expect(got).toEqual([[1, true]])
  })
  it('stops when the page is closed', async () => {
    let n = 0; await expect(withAiRetry(async () => { n++; throw new Error('429') }, { waits: [1, 1], stop: () => true })).rejects.toThrow(); expect(n).toBe(1)
  })
  it('errors read in Thai', () => {
    expect(isTransientAi(new Error('Unauthorized'))).toBe(false)
    expect(aiErrorText(Object.assign(new Error('Unauthorized'), { status: 401 }))).toContain('ล็อกอินใหม่')
    expect(aiErrorText(Object.assign(new Error('boom'), { status: 500 }))).toContain('ขัดข้องชั่วคราว')
  })
  it('LINE: busy model → tries the other one', async () => {
    const urls = []
    const f = async u => { urls.push(u); return urls.length === 1 ? { ok: false, status: 503 } : { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text: '{"a":1}' }] } }] }) } }
    expect(await askGeminiDoc({ GEMINI_API_KEY: 'k' }, {}, f)).toBe('{"a":1}')
    expect(urls.length).toBe(2)
    await expect(askGeminiDoc({ GEMINI_API_KEY: 'k' }, {}, async () => ({ ok: false, status: 503 }))).rejects.toThrow('503')
  })
})
