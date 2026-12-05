import { describe, it, expect } from 'vitest'
import { parseLineCommand } from './daily-report.js'
import { parseOpsSpec } from '../src/utils/opsQuestions.js'
import { stockAnswer } from '../src/utils/stockQuestions.js'

describe('v1.0.1780 LINE สต็อกค้าง / ลีดยังไม่โทร / รอนานสุด', () => {
  it('route', () => {
    expect(parseLineCommand('รถคันไหนจอดนานสุด')).toEqual({ type: 'stockaged' })
    expect(parseLineCommand('รถค้างสต็อกเกิน 90 วัน')).toEqual({ type: 'stockaged', days: 90 })
    expect(parseLineCommand('ลูกค้าคนไหนรอนานสุด')).toEqual({ type: 'waitcar' })
    expect(parseLineCommand('ลีดที่ยังไม่โทร').kind).toBe('newcust')
    expect(parseOpsSpec('ลีดที่ยังไม่ได้ติดต่อ')).toEqual({ kind: 'newcust', nofollow: true, period: 'week' })
    expect(parseLineCommand('สต็อก S07').type).toBe('stock')
  })
  it('stockAnswer aged เรียงจากจอดนานสุด', () => {
    const vehicles = [
      { status: 'available', model: 'S07', color: 'ขาว', arrivedAt: '2026-08-01' },
      { status: 'available', model: 'V', color: 'ดำ', arrivedAt: '2026-11-30' },
      { status: 'reserved', model: 'S07', arrivedAt: '2026-01-01' },
    ]
    const t = stockAnswer({ vehicles, spec: { aged: true }, today: '2026-12-06' }).text
    expect(t).toContain('1 คัน')
    expect(t).toContain('127 วัน')
  })
})
