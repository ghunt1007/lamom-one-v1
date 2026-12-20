// (v1.0.2609) หน้าใบเสนอบอกว่ามีรถพร้อมส่งไหม
import { describe, it, expect } from 'vitest'
import { quoteStock } from '../src/utils/quoteShare.js'
import { orderNeeds } from '../src/utils/orderNeeds.js'
import { handleQuoteView } from './quoteShare.js'

const vehicles = [
  { brand: 'DEEPAL', model: 'S07', color: 'ขาว', status: 'available' },
  { brand: 'DEEPAL', model: 'S07', color: 'ดำ', status: 'available' },
  { brand: 'DEEPAL', model: 'S07', color: 'ดำ', status: 'available' },
  { brand: 'DEEPAL', model: 'S07', color: 'เทา', status: 'transit' },
]
const bookings = [{ brand: 'DEEPAL', model: 'S07', colorOut: 'ขาว', status: 'รอรถ', custName: 'ก' }]

describe('quoteStock (v1.0.2609)', () => {
  const rows = orderNeeds({ bookings, vehicles, orders: [] })
  it('color with free car', () => { expect(quoteStock({ brand: 'DEEPAL', model: 'S07', color: 'ดำ' }, rows)).toEqual({ text: '✅ มีรถพร้อมส่ง สีดำ', ready: true }) })
  it('reserved color → other colors, coming color', () => {
    expect(quoteStock({ brand: 'DEEPAL', model: 'S07', color: 'ขาว' }, rows).text).toBe('✅ สีที่พร้อมส่งตอนนี้: ดำ')
    expect(quoteStock({ brand: 'DEEPAL', model: 'S07', color: 'เทา' }, rows).text).toBe('🚢 รถสีเทากำลังมา · สีที่พร้อมส่งตอนนี้: ดำ')
  })
  it('no color / unknown model', () => {
    expect(quoteStock({ brand: 'DEEPAL', model: 'S07 (2026)' }, rows).text).toBe('✅ มีรถพร้อมส่ง สีดำ')
    expect(quoteStock({ brand: 'DEEPAL', model: 'L07' }, rows)).toBe(null)
  })
  it('quote view includes stock, never counts', async () => {
    const T = 'ABCDEFGHJKLMNPQRSTUVWX'
    const q = { id: 'q1', shareToken: T, status: 'sent', customerName: 'วิภา', brand: 'DEEPAL', model: 'S07', color: 'ดำ', finalPrice: 1000000, createdDate: '2026-12-20' }
    const r = await handleQuoteView(new URL('https://w/quote/view?t=' + T + '&p=1'), { findByToken: async () => q, stockRows: async () => rows, now: Date.now() }, '8.8.9.1')
    expect(r.body.stock).toEqual({ text: '✅ มีรถพร้อมส่ง สีดำ', ready: true })
    expect(JSON.stringify(r.body.stock)).not.toMatch(/\d/)
  })
})
