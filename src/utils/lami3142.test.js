// (v1.0.3142) ถามรายลูกค้า: จองแล้วยัง · ควรโทรเมื่อไหร่ · จองกับใคร · มีไลน์ไหม
import { describe, it, expect } from 'vitest'
import { custAsk } from './custAsk.js'

describe('v1.0.3142', () => {
  it('topics', () => {
    expect(custAsk('มาลีจองแล้วยัง')).toEqual({ who: 'มาลี', topic: 'booked' })
    expect(custAsk('คุณมาลีทำใบจองหรือยัง')).toEqual({ who: 'มาลี', topic: 'booked' })
    expect(custAsk('มาลีควรโทรเมื่อไหร่')).toEqual({ who: 'มาลี', topic: 'next' })
    expect(custAsk('มาลีจองกับใคร')).toEqual({ who: 'มาลี', topic: 'seller' })
    expect(custAsk('มาลีมีไลน์ไหม')).toEqual({ who: 'มาลี', topic: 'line' })
    expect(custAsk('ใครจองแล้วยัง')).toBeNull()
  })
})
