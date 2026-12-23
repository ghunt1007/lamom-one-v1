import { it, expect } from 'vitest'
import { payAskName } from './payAsk.js'
import { briefTarget } from './customerBrief.js'
import { parseLineCommand } from '../../workers/daily-report.js'
it('ถามเงินที่ลูกค้าต้องจ่าย → ชื่อลูกค้า', () => {
  for (const q of ['วิภาต้องจ่ายอีกเท่าไหร่', 'วิภาจ่ายเงินครบหรือยัง', 'ต้องเก็บเงินวิภาเท่าไหร่', 'วันรับรถวิภาต้องเตรียมเงินเท่าไร', 'วิภาเหลือจ่ายเท่าไหร่', 'คุณวิภาโอนมาแล้วเท่าไหร่ครับ', 'เก็บเงินจากคุณวิภาวันรับรถเท่าไหร่?']) {
    expect(payAskName(q), q).toBe('วิภา')
    expect(briefTarget(q, [{ id: '1', firstName: 'วิภา', lastName: 'ดี' }])?.id, q).toBe('1')
    expect(parseLineCommand(q), q).toEqual({ type: 'find', q: 'วิภา', pay: true })
  }
  expect(payAskName('มานะต้องจ่ายอีกเท่าไหร่')).toBe('มานะ')
})
it('เรื่องอื่นไม่ถูกแย่งไป', () => {
  for (const q of ['ใครค้างจ่ายบ้าง', 'ต้องจ่ายอีกเท่าไหร่', 'ค่าคอมเดือนนี้จ่ายเท่าไหร่', 'ผ่อนเดือนละเท่าไหร่', 'ดาวน์ 100000 ต้องจ่ายเท่าไหร่', 'ลูกค้าต้องจ่ายอีกเท่าไหร่', 'โอนมาแล้วเท่าไหร่', 'วิภาจ่ายดาวน์แล้ว', 'ร้านต้องจ่ายภาษีเท่าไหร่']) expect(payAskName(q), q).toBe('')
})
