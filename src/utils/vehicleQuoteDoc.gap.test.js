import { describe, it, expect, vi } from 'vitest'
vi.mock('./print.js', () => ({ docHeader: () => '', docFooter: () => '', esc: s => String(s ?? ''), printDocument: () => {} }))
import { vehicleQuoteHtml } from './vehicleQuoteDoc.js'

describe('ใบเสนอราคาพิมพ์: ราคาสุทธิต้องอธิบายได้', () => {
  it('ส่วนลดที่ไม่ได้แยกช่อง → มีแถว ส่วนลดเพิ่มเติม', () => {
    const h = vehicleQuoteHtml({ basePrice: 1299000, finalPrice: 1249000 })
    expect(h).toContain('ส่วนลดเพิ่มเติม'); expect(h).toContain('-50,000')
  })
  it('ตัวเลขตรงกันอยู่แล้ว → ไม่เพิ่มแถว', () => {
    const h = vehicleQuoteHtml({ basePrice: 1299000, discount: 50000, finalPrice: 1249000 })
    expect(h).not.toContain('ส่วนลดเพิ่มเติม'); expect(h).not.toContain('ค่าใช้จ่ายอื่น')
  })
  it('สุทธิสูงกว่ารายการ → ค่าใช้จ่ายอื่น', () => {
    expect(vehicleQuoteHtml({ basePrice: 1000000, finalPrice: 1010000 })).toContain('ค่าใช้จ่ายอื่น')
  })
})
