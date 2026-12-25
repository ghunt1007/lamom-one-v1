// (v1.0.3141) "ของแถมมาลี" = ของแถมของลูกค้าคนนั้น
import { describe, it, expect } from 'vitest'
import { custAsk } from './custAsk.js'

describe('v1.0.3141', () => {
  it('gift per customer', () => {
    expect(custAsk('ของแถมมาลี')).toEqual({ who: 'มาลี', topic: 'gift' })
    expect(custAsk('ของแถมของคุณวิภามีอะไรบ้าง')).toEqual({ who: 'วิภา', topic: 'gift' })
    expect(custAsk('ของแถมที่ยังไม่ได้ส่ง')).toBeNull()
  })
})
