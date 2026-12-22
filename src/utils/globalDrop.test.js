import { describe, it, expect } from 'vitest'
import { dropRoute, isFileDrag, takeDropped, setDropTarget } from './globalDrop.js'

describe('v1.0.2712 globalDrop', () => {
  it('routes to doc reader; binds customer when in customer file', () => {
    expect(dropRoute('/crm/bookings', '?id=b1')).toBe('/ai/doc-reader')
    expect(dropRoute('/crm/customers', '?id=cu5')).toBe('/ai/doc-reader?customer=cu5')
    expect(dropRoute('/crm/customers', '')).toBe('/ai/doc-reader')
    expect(dropRoute('/crm/customers', '?id=' + encodeURIComponent('<x>'))).toBe('/ai/doc-reader')
  })
  it('only file drags count', () => {
    expect(isFileDrag({ dataTransfer: { types: ['Files'] } })).toBe(true)
    expect(isFileDrag({ dataTransfer: { types: ['text/plain'] } })).toBe(false)
    expect(isFileDrag({})).toBe(false)
  })
  it('takeDropped empty by default; setDropTarget accepts only functions', () => {
    expect(takeDropped()).toEqual([])
    setDropTarget('x'); setDropTarget(null)
  })
})

import { pastedFiles } from './globalDrop.js'
describe('v1.0.2721 pastedFiles', () => {
  it('renames screenshots, keeps real names, empty when none', () => {
    const a = new File(['x'], 'image.png', { type: 'image/png' }), b = new File(['y'], 'บัตร.jpg', { type: 'image/jpeg' })
    const out = pastedFiles({ files: [a, b] }, 111)
    expect(out[0].name).toBe('รูปที่วาง-111-1.png'); expect(out[1]).toBe(b)
    expect(pastedFiles(null)).toEqual([])
  })
})
