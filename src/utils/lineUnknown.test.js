import { describe, it, expect } from 'vitest'
import { parseLineUnknown, thaiStamp, lineUnknownCard } from './lineUnknown.js'

describe('lineUnknown (v1.0.1679)', () => {
  it('parses the worker log and renders Thai date/time', () => {
    const items = parseLineUnknown({ items: JSON.stringify([{ q: 'ช่วยเขียนแคปชั่น <b>', at: '2026-11-30T02:05:00.000Z' }, { q: '  ' }, null]) })
    expect(items).toEqual([{ q: 'ช่วยเขียนแคปชั่น <b>', at: '2026-11-30T02:05:00.000Z' }])
    expect(thaiStamp('2026-11-30T02:05:00.000Z')).toBe('30/11/2569 09:05')
    const html = lineUnknownCard(items)
    expect(html).toContain('30/11/2569 09:05'); expect(html).toContain('&lt;b&gt;'); expect(html).not.toContain('<b>ช่วย')
    expect(parseLineUnknown(null)).toEqual([]); expect(parseLineUnknown({ items: 'bad' })).toEqual([]); expect(lineUnknownCard([])).toBe('')
  })
})
