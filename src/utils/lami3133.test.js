// (v1.0.3133) ถามรายลูกค้า: เลือกสีอะไร · โทรมาล่าสุดเมื่อไหร่
import { describe, it, expect } from 'vitest'
import { custAsk } from './custAsk.js'

describe('v1.0.3133', () => {
  it('topics', () => {
    expect(custAsk('มาลีเลือกสีอะไร')).toEqual({ who: 'มาลี', topic: 'car' })
    expect(custAsk('มาลีโทรมาล่าสุดเมื่อไหร่')).toEqual({ who: 'มาลี', topic: 'last' })
    expect(custAsk('มาลีมาล่าสุดเมื่อไหร่')?.topic).toBe('visits')
  })
})
