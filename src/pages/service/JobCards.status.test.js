import { describe, it, expect, vi } from 'vitest'
vi.mock('../../core/db.js', () => ({ listDocs: vi.fn(), createDoc: vi.fn(), updateDocData: vi.fn(), softDelete: vi.fn() }))
const { normJobStatus } = await import('./JobCards.js')

describe('normJobStatus', () => {
  it('keeps canonical keys', () => { expect(normJobStatus('inprogress')).toBe('inprogress'); expect(normJobStatus('qc')).toBe('qc') })
  it('maps imported variants', () => {
    expect(normJobStatus('in_progress')).toBe('inprogress')
    expect(normJobStatus('pending')).toBe('waiting')
    expect(normJobStatus('กำลังซ่อม')).toBe('inprogress')
    expect(normJobStatus('Completed')).toBe('done')
    expect(normJobStatus('received')).toBe('checkin')
  })
  it('leaves unknown values alone', () => { expect(normJobStatus('xyz')).toBe('xyz') })
})
