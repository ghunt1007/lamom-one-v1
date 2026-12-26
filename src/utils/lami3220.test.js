import { describe, it, expect } from 'vitest'
import { custAsk, custAskLine } from './custAsk.js'
import { parseLineCommand } from '../../workers/daily-report.js'
const today = '2026-12-26'
describe('v1.0.3220 ถามรายลูกค้า', () => {
  it('route', () => {
    expect(custAsk('รถมาลีถึงไหนแล้ว')).toEqual({ who: 'มาลี', topic: 'track' })
    expect(custAsk('สถานะใบจองมาลี')).toEqual({ who: 'มาลี', topic: 'track' })
    expect(custAsk('มาลีสีอะไร')).toEqual({ who: 'มาลี', topic: 'car' })
    expect(custAsk('มาลีมีรถเก่าเทิร์นไหม')).toEqual({ who: 'มาลี', topic: 'old' })
    expect(custAsk('รถรุ่นนี้สีอะไร')).toBeNull(); expect(custAsk('รถถึงไหนแล้ว')).toBeNull()
    expect(parseLineCommand('รถมาลีถึงไหนแล้ว')).toMatchObject({ type: 'find', q: 'มาลี', ask: 'track' })
  })
  it('track answer', () => {
    const b = { status: 'รอรถ', brand: 'DEEPAL', model: 'S07', bookingNo: 'BK-1', bookingDate: '2026-12-01', deliveryDate: '2027-01-10', financeCo: 'กสิกร', finStatus: 'ผ่าน' }
    const t = custAskLine('track', { c: { firstName: 'มาลี' }, b, today })
    expect(t).toContain('📍 สถานะใบจอง: รอรถ'); expect(t).toContain('ยังไม่ได้จับคู่รถ'); expect(t).toContain('🏦 ไฟแนนซ์ กสิกร: ผ่าน'); expect(t).toContain('นัดรับรถ 10/01/2570')
    expect(custAskLine('track', { c: {}, b: { ...b, vin: 'LVT123', payType: 'สด', financeCo: '' }, today })).toContain('เลขตัวถัง LVT123')
    expect(custAskLine('track', { c: {}, b: { ...b, status: 'ถอนจอง' }, today })).toContain('ถอนจองแล้ว')
  })
})
