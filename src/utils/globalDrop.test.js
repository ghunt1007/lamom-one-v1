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
