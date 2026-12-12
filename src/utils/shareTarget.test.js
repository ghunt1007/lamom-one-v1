import { describe, it, expect } from 'vitest'
import { sharedText, captureShare, takeShared } from './shareTarget.js'

const mem = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) } }

describe('share target (v1.0.2170)', () => {
  it('joins title/text/url without duplicates', () => {
    expect(sharedText('?text=' + encodeURIComponent('คุณเอ 0812345678 สนใจ S07'))).toBe('คุณเอ 0812345678 สนใจ S07')
    expect(sharedText('?title=a&text=a&url=http://x')).toBe('a\nhttp://x')
    expect(sharedText('')).toBe('')
  })
  it('captures only on /share, then hands the text over once', () => {
    const s = mem(); let url = ''
    const hist = { replaceState: (_a, _b, u) => { url = u } }
    expect(captureShare({ pathname: '/crm', search: '?text=x' }, s, hist)).toBe('')
    expect(captureShare({ pathname: '/share', search: '?text=hello' }, s, hist)).toBe('hello')
    expect(url).toBe('/')
    expect(takeShared(s)).toBe('hello')
    expect(takeShared(s)).toBe('')
  })
})
