import { describe, it, expect } from 'vitest'
import { plateNotifyAnswer, parseOpsSpec } from './opsQuestions.js'
describe('white plate notify / pickup (v1.0.1566)', () => {
  const today = '2026-11-28'
  const mk = (id, o) => ({ id, custName: 'ลูกค้า' + id, status: 'ส่งมอบแล้ว', actualDeliveryDate: '2026-10-01', whitePlate: '1กข' + id, ...o })
  it('splits not-notified and not-picked-up', () => {
    const t = plateNotifyAnswer([mk('a', {}), mk('b', { customerNotified: 'Y' }), mk('c', { customerNotified: 'Y', whitePlateReceived: 'Y' }), mk('d', { whitePlate: '' })], { today }).text
    expect(t).toContain('ยังไม่แจ้งลูกค้า 1 คัน')
    expect(t).toContain('ลูกค้าa')
    expect(t).toContain('ลูกค้ายังไม่มารับป้าย 1 คัน')
    expect(t).toContain('ลูกค้าb')
    expect(t).not.toContain('ลูกค้าc')
    expect(t).not.toContain('ลูกค้าd')
  })
  it('honest when columns unused', () => {
    expect(plateNotifyAnswer([mk('a', {})], { today }).text).toContain('ยังไม่มีใบไหนกรอกช่อง')
  })
  it('routes', () => {
    expect(parseOpsSpec('ป้ายขาวมาแล้วใครยังไม่ได้แจ้งลูกค้า')).toEqual({ kind: 'plate', notify: true })
    expect(parseOpsSpec('ลูกค้าคนไหนยังไม่มารับป้าย')).toEqual({ kind: 'plate', notify: true })
    expect(parseOpsSpec('ใครยังไม่ได้ป้ายขาว')).toEqual({ kind: 'plate' })
  })
})

import { parseLineCommand } from '../../workers/daily-report.js'
describe('LINE plate commands (v1.0.1567)', () => {
  it('parses', () => {
    expect(parseLineCommand('ป้ายขาว')).toEqual({ type: 'plate' })
    expect(parseLineCommand('รับป้าย')).toEqual({ type: 'plate', notify: true })
  })
})
