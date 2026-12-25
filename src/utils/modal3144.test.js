import { describe, it, expect, vi } from 'vitest'
import { scrollToFieldError } from './modal.js'

const el = (rect, extra = {}) => ({ getBoundingClientRect: () => rect, ...extra })

describe('scrollToFieldError', () => {
  it('scrolls an off-screen field error into view and focuses its field', () => {
    const field = { focus: vi.fn() }
    const er = el({ top: 1500, bottom: 1520, height: 20 }, {
      scrollIntoView: vi.fn(),
      closest: s => s === '.modal-body' ? el({ top: 100, bottom: 700 }) : { querySelector: () => field },
    })
    scrollToFieldError(er)
    expect(er.scrollIntoView).toHaveBeenCalled()
    expect(field.focus).toHaveBeenCalled()
  })
  it('does not scroll when the error is already visible', () => {
    const er = el({ top: 300, bottom: 320, height: 20 }, {
      scrollIntoView: vi.fn(),
      closest: s => s === '.modal-body' ? el({ top: 100, bottom: 700 }) : null,
    })
    scrollToFieldError(er)
    expect(er.scrollIntoView).not.toHaveBeenCalled()
  })
})
