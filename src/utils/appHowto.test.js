import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { APP_HOWTO, appHowtoAsk, appHowto } from './appHowto.js'
import { howtoAsk, howtoText } from './saleHowto.js'

const root = path.resolve(__dirname, '../..'), router = fs.readFileSync(path.join(root, 'src/core/router.js'), 'utf8')
describe('ถามวิธีทำงานในแอป', () => {
  it('จับคำถามที่พนักงานถามจริง', () => {
    const t = { ออกใบแจ้งหนี้ยังไง: 'invoice', ส่งเอกสารให้สำนักงานบัญชียังไง: 'acctpack', ปิดบัญชีเดือนยังไง: 'close', เปิดจอโชว์รูมยังไง: 'tv', ทำใบลดหนี้ยังไง: 'credit', รับรถเข้าสต็อกยังไง: 'receive', เปิดใบงานซ่อมยังไง: 'job', จ่ายเงินเดือนยังไง: 'payroll', เพิ่มแคมเปญยังไง: 'promo', 'ส่งออก excel ยังไง': 'excel', เชื่อมไลน์ยังไง: 'line', วิธีเปิดใบจอง: 'booking', 'บันทึก OT ยังไง': 'ot', เพิ่มลูกค้าตรงไหน: 'custadd' }
    for (const [q, k] of Object.entries(t)) expect(howtoAsk(q), q).toBe('app:' + k)
  })
  it('ไม่แย่งคำถามอื่น', () => {
    for (const q of ['วิภาจองยังไง', 'ลูกค้าจองรถยังไง', 'งานซ่อมเป็นยังไงบ้าง', 'วันนี้ขายเป็นไง', 'ตั้งราคาล้างรถยังไง', 'จ่ายเงินเดือนหรือยัง', 'รับรถเข้าสต็อกกี่คัน']) expect(appHowtoAsk(q), q).toBe('')
    expect(howtoAsk('วิธีถอนจอง')).toBe('wdsteps')
    expect(howtoAsk('ออกใบเสนอราคายังไง')).toBe('mkquote')
  })
  it('ทุกข้อเปิดหน้าที่มีจริง และชื่อปุ่มตรงกับหน้านั้น', () => {
    for (const [key, , , p, , btn] of APP_HOWTO) {
      if (!p) continue
      const m = router.match(new RegExp(`'${p.replace(/\//g, '\\/')}':\\s*\\(\\) => import\\('\\.\\./([^']+)'`))
      expect(m, `${key}: ไม่มีหน้า ${p}`).toBeTruthy()
      const src = fs.readFileSync(path.join(root, 'src', m[1]), 'utf8') + (key === 'cost' ? fs.readFileSync(path.join(root, 'src/utils/costFill.js'), 'utf8') : '')
      const word = btn.replace(/^[^ก-๙A-Za-z]+/, '')
      if (btn) expect(src.includes(word) || src.includes(word.replace('+ ', '')), `${key}: ปุ่ม ${btn} ไม่มีใน ${m[1]}`).toBe(true)
      expect(howtoText('app:' + key)).toContain('🧭')
    }
    expect(appHowto('app:invoice').go.path).toBe('/finance/invoice')
  })
})
