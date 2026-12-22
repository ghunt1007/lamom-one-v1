import { describe, it, expect, vi } from 'vitest'
import { onAdded, onRemoved, consumeModalBack, modalBackPending, afterModalBack } from './modalBack.js'

describe('navigate waits for a closing modal back-step (v1.0.2695)', () => {
  it('runs after the back popstate, not before', () => {
    const hist = { state: null, pushState(s) { this.state = s }, back() { this.state = null } }
    const loc = { href: 'https://x/crm/quotation' }
    const el = { id: 'mX', matches: () => true }
    onAdded(el, { mobile: true, hist, loc })
    onRemoved(el, { hist })
    expect(modalBackPending()).toBe(true)
    const fn = vi.fn()
    afterModalBack(fn)
    expect(fn).not.toHaveBeenCalled()
    consumeModalBack({ isTrusted: true }, { getElementById: () => null })
    expect(fn).toHaveBeenCalledTimes(1)
    expect(modalBackPending()).toBe(false)
  })
  it('falls back after a timeout if the back never arrives', async () => {
    vi.useFakeTimers()
    const fn = vi.fn()
    afterModalBack(fn, 400)
    vi.advanceTimersByTime(401)
    expect(fn).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })
})
