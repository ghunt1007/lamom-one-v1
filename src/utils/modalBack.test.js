import { describe, it, expect } from 'vitest'
import { onAdded, onRemoved, consumeModalBack, _stack } from './modalBack.js'

function fakeHist() {
  const entries = [{ state: null }]; let i = 0; const pops = []
  return {
    get state() { return entries[i].state },
    pushState(s) { entries.splice(i + 1); entries.push({ state: s }); i++ },
    back() { if (i > 0) { i--; pops.push('back') } },
    pops,
  }
}
const el = (id) => ({ id, matches: () => true })

describe('modalBack (v1.0.2171)', () => {
  it('pushes on open (mobile only) and silently backs out when closed by the app', () => {
    const hist = fakeHist()
    expect(onAdded(el('a'), { mobile: false, hist, loc: { href: '/x' } })).toBe(false)
    expect(onAdded(el('a'), { mobile: true, hist, loc: { href: '/x' } })).toBe(true)
    expect(hist.state).toEqual({ __modal: 'a' })
    expect(onRemoved(el('a'), { hist })).toBe(true)
    expect(hist.pops).toEqual(['back'])
    expect(consumeModalBack({ isTrusted: true })).toBe(true)   // our own back → ignored by router
    expect(consumeModalBack({ isTrusted: true }, { getElementById: () => null })).toBe(false)
  })
  it('user back closes the top window instead of leaving the page', () => {
    const hist = fakeHist()
    onAdded(el('b'), { mobile: true, hist, loc: { href: '/x' } })
    let removed = false
    const doc = { getElementById: id => (id === 'b' ? { remove: () => { removed = true } } : null) }
    hist.back()
    expect(consumeModalBack({ isTrusted: true }, doc)).toBe(true)
    expect(removed).toBe(true)
    expect(_stack.length).toBe(0)
    expect(onRemoved(el('b'), { hist })).toBe(false) // already handled, no extra back
  })
})

describe('modalBack swap (close one, open another at once)', () => {
  it('waits for the pending back before pushing the new window', async () => {
    const m = await import('./modalBack.js')
    const entries = [{ state: null }]; let i = 0
    const hist = { get state() { return entries[i].state }, pushState(s) { entries.splice(i + 1); entries.push({ state: s }); i++ }, back() { i-- } }
    const loc = { href: '/x' }
    globalThis.history = hist; globalThis.location = loc
    m.onAdded(el('d'), { mobile: true, hist, loc })
    expect(m.onRemoved(el('d'), { hist })).toBe(true)          // back queued (skip 1)
    expect(m.onAdded(el('r'), { mobile: true, hist, loc })).toBe(true)  // deferred
    expect(entries.length).toBe(2)
    const doc = { getElementById: id => (id === 'r' ? { remove() {} } : null) }
    expect(m.consumeModalBack({ isTrusted: true }, doc)).toBe(true)
    expect(hist.state).toEqual({ __modal: 'r' })
    expect(m._stack).toContain('r')
    delete globalThis.history; delete globalThis.location
  })
})
