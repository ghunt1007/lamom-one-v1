import { describe, it, expect } from 'vitest'
import { referralOwedLine } from './daily-report.js'

describe('18:00 owed line splits freelancers', () => {
  it('two lines, freelancer uses own rate', () => {
    const refs = [{ name: 'คุณเอ', code: 'R1' }, { name: 'ฟรีแลนซ์บี', code: 'F1', kind: 'freelance', rate: 3000 }, { name: 'ซี', code: 'F2', kind: 'freelance' }]
    const cust = [{ referralCode: 'R1', stage: 'delivered' }, { referralCode: 'F1', stage: 'delivered' }, { referralCode: 'F2', stage: 'delivered' }]
    expect(referralOwedLine(refs, cust)).toBe('💸 ค่าแนะนำเพื่อนค้างจ่าย ฿5,000 (1 คน: คุณเอ ฿5,000) — กดจ่ายที่หน้า 🔗 ลิงก์แนะนำเพื่อน\n💸 ค่าตอบแทนฟรีแลนซ์ค้างจ่าย ฿3,000 (1 คน: ฟรีแลนซ์บี ฿3,000) — กดจ่ายที่หน้า 🧑‍💼 ฟรีแลนซ์')
  })
})
