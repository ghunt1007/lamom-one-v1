import { describe, it, expect } from 'vitest'
import { healStage } from './customerStage.js'
describe('healStage', () => {
  it('turns a lifecycle value back into a sales stage', () => {
    expect(healStage({ id: 1, stage: 'at_risk' })).toEqual({ id: 1, stage: 'pp', lifecycleStage: 'at_risk' })
    expect(healStage({ stage: 'champion', bookingId: 'b' }).stage).toBe('booking')
  })
  it('leaves everything else alone', () => {
    for (const c of [null, undefined, {}, { stage: 'lead' }, { stage: 'delivered' }, { stage: '' }]) expect(healStage(c)).toBe(c)
  })
})
