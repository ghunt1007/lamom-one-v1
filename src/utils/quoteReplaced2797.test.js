import { describe, it, expect } from 'vitest'
import { quoteFollowItems, withoutReplaced } from './quoteQuestions.js'
const q = (id, createdDate, x = {}) => ({ id, customerId: 'c1', customerName: 'ก', model: 'S07', status: 'sent', createdDate, sentDate: createdDate, validUntil: '2026-12-24', ...x })
describe('old quote replaced by a newer one (v1.0.2797)', () => {
  const today = '2026-12-23'
  it('stops chasing the old quote of the same car', () => {
    const list = [q('old', '2026-12-01'), q('new', '2026-12-22', { validUntil: '2027-01-21' })]
    expect(quoteFollowItems([list[0]], today).map(x => x.id)).toEqual(['old'])
    expect(quoteFollowItems(list, today)).toEqual([])
  })
  it('keeps other models, unsent replacements, other people and accepted quotes', () => {
    const old = q('old', '2026-12-01')
    for (const n of [q('n', '2026-12-22', { model: 'S05' }), q('n', '2026-12-22', { status: 'draft' }), q('n', '2026-12-22', { customerId: 'c2' }), q('n', '2026-12-22', { deleted: true })]) expect(withoutReplaced([old, n])).toContain(old)
    const ok = q('ok', '2026-12-01', { status: 'accepted' })
    expect(withoutReplaced([ok, q('n', '2026-12-22')])).toContain(ok)
  })
  it('matches by phone and never drops both of two same-day quotes', () => {
    const p = { customerId: null, phone: '081-111-1111' }
    expect(withoutReplaced([q('a', '2026-12-01', p), q('b', '2026-12-05', { ...p, phone: '0811111111' })]).map(x => x.id)).toEqual(['b'])
    expect(withoutReplaced([q('a', '2026-12-05'), q('b', '2026-12-05')])).toHaveLength(2)
  })
})
