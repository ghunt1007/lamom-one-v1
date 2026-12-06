import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'

describe('v1.0.1978 LINE sales phrasing', () => {
  it('hot list', () => {
    expect(parseLineCommand('ลูกค้า hot ของฉัน')).toMatchObject({ type: 'ops', kind: 'hotlist' })
    expect(parseLineCommand('ลีดร้อนมีใครบ้าง')).toMatchObject({ type: 'ops', kind: 'hotlist' })
    expect(parseLineCommand('hot ของผม')).toMatchObject({ type: 'ops', kind: 'hotlist' })
    expect(parseLineCommand('ร้อน สมชาย')).toMatchObject({ type: 'temp', q: 'สมชาย' })
  })
  it('summary', () => {
    expect(parseLineCommand('สรุปยอดวันนี้')).toEqual({ type: 'report' })
    expect(parseLineCommand('สรุปงานขาย')).toEqual({ type: 'report' })
    expect(parseLineCommand('สรุปงานขายเดือนนี้')).toMatchObject({ type: 'mystats' })
  })
  it('phone lookup', () => {
    expect(parseLineCommand('เบอร์วิภา')).toEqual({ type: 'find', q: 'วิภา' })
    expect(parseLineCommand('วิภา เบอร์อะไร')).toEqual({ type: 'find', q: 'วิภา' })
    expect(parseLineCommand('ขอเบอร์ คุณสมชาย ใจดี')).toEqual({ type: 'find', q: 'สมชาย ใจดี' })
    expect(parseLineCommand('เบอร์โชว์รูม')).not.toMatchObject({ type: 'find' })
  })
  it('not contacted', () => {
    expect(parseLineCommand('ลูกค้าที่ยังไม่ได้ติดต่อ')).toMatchObject({ type: 'ops', kind: 'newcust', spec: { nofollow: true } })
    expect(parseLineCommand('ลีดค้างไม่ได้โทร')).toMatchObject({ type: 'ops', kind: 'newcust' })
  })
})

describe('v1.0.1979 name-first lost deal', () => {
  it('parses', () => {
    expect(parseLineCommand('วิภาซื้อที่อื่นแล้ว')).toEqual({ type: 'lost', q: 'วิภา', reason: 'ซื้อที่อื่น' })
    expect(parseLineCommand('สมชายไปซื้อ BYD แล้วครับ')).toEqual({ type: 'lost', q: 'สมชาย', reason: 'ซื้อ BYD' })
    expect(parseLineCommand('ลูกค้าคนไหนซื้อที่อื่นแล้ว')).not.toMatchObject({ type: 'lost', q: 'คนไหน' })
  })
})

describe('v1.0.1980 stock / finance / waiting car', () => {
  it('routes', () => {
    expect(parseLineCommand('รถว่างมีรุ่นอะไรบ้าง')).toEqual({ type: 'stock', q: '' })
    expect(parseLineCommand('สต็อกเหลือกี่คัน')).toEqual({ type: 'stock', q: '' })
    expect(parseLineCommand('สต็อก S07')).toEqual({ type: 'stock', q: 'S07' })
    expect(parseLineCommand('สต็อก')).toEqual({ type: 'stock', q: '' })
    expect(parseLineCommand('รถว่างคันไหนให้ใคร')).not.toEqual({ type: 'stock', q: 'คันไหนให้ใคร' })
    expect(parseLineCommand('รอไฟแนนซ์กี่คน')).toEqual({ type: 'finwait' })
    expect(parseLineCommand('ลูกค้าที่จองแต่ยังไม่ส่งมอบ')).toEqual({ type: 'waitcar' })
    expect(parseLineCommand('จองแล้วยังไม่ได้รับรถ')).toEqual({ type: 'waitcar' })
  })
})
