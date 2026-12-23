import { describe, it, expect } from 'vitest'
import { parseLeadText, maskContacts, parseLeadNameReply } from './leadText.js'

describe('parseLeadText', () => {
  it('finds phone, model, source, hot', () => {
    const r = parseLeadText('สวัสดีครับ เห็นเพจ Facebook สนใจ Deepal S07 ขอราคาหน่อย เบอร์ 081-234-5678', ['DEEPAL S07', 'DEEPAL L07'])
    expect(r).toEqual({ contact: '0812345678', model: 'DEEPAL S07', source: 'facebook', hot: true, name: '' })
  })
  it('handles +66 and LINE id', () => {
    expect(parseLeadText('โทร +66 81 234 5678').contact).toBe('0812345678')
    expect(parseLeadText('แอดไลน์ line: @somchai99 นะคะ').contact).toBe('@somchai99')
  })
  it('nothing found', () => {
    expect(parseLeadText('สนใจครับ')).toEqual({ contact: '', model: '', source: '', hot: false, name: '' })
  })
})
describe('maskContacts', () => {
  it('hides phone and line', () => {
    const m = maskContacts('ชื่อเอ 0812345678 ไลน์ @abc123')
    expect(m).not.toContain('081')
    expect(m).not.toContain('abc123')
  })
})
describe('parseLeadNameReply', () => {
  it('reads json', () => { expect(parseLeadNameReply('```json\n{"name":"สมชาย","model":"S07","summary":"ขอราคา"}\n```')).toEqual({ name: 'สมชาย', model: 'S07', summary: 'ขอราคา' }) })
  it('bad', () => { expect(parseLeadNameReply('no')).toBeNull() })
})

describe('parseLeadText — spoken input', () => {
  it('matches model by name without brand and spoken facebook', () => {
    const r = parseLeadText('คุณสมชาย 081 234 5678 สนใจ s05 มาจากเฟซบุ๊ก', ['DEEPAL S07', 'DEEPAL S05'])
    expect(r.model).toBe('DEEPAL S05')
    expect(r.contact).toBe('0812345678')
    expect(r.source).toBe('facebook')
  })
})

describe('parseLeadText — name', () => {
  it('reads explicit names', () => {
    expect(parseLeadText('คุณสมชาย 081 234 5678').name).toBe('สมชาย')
    expect(parseLeadText('สวัสดีค่ะ ชื่อ วิภา ค่ะ สนใจรถ').name).toBe('วิภา')
    expect(parseLeadText('ชื่อนิดค่ะ').name).toBe('นิด')
  })
  it('leaves name empty when unclear', () => {
    expect(parseLeadText('สนใจรถครับ ราคาเท่าไหร่').name).toBe('')
  })
})

import { parseLineLead } from './leadText.js'
describe('parseLineLead (v1.0.1831)', () => {
  const M = ['DEEPAL S07', 'DEEPAL S05']
  it('parses', () => {
    expect(parseLineLead('ลีดใหม่ สมชาย 081-234-5678 S07 hot', M)).toMatchObject({ name: 'สมชาย', contact: '0812345678', model: 'DEEPAL S07', source: 'walk-in', hot: true })
    expect(parseLineLead('เพิ่มลีด คุณวิภา ใจดี @vipa สนใจ S05 จากเฟส', M)).toMatchObject({ name: 'วิภา ใจดี', contact: '@vipa', model: 'DEEPAL S05', source: 'facebook', hot: false })
    expect(parseLineLead('ลูกค้าใหม่ วันนี้', M)).toBe(null)
    expect(parseLineLead('ลีดใหม่ 0812345678', M)).toBe(null)
    expect(parseLineLead('ลีดใหม่', M)).toBe(null)
  })
})

describe('model match as a word (v1.0.1872)', () => {
  it('does not match "7" inside S07 and ignores year suffix', () => {
    const models = ['7', 'S07 (2024)', 'S05', 'X', '7X']
    expect(parseLeadText('สนใจ S07', models).model).toBe('S07 (2024)')
    expect(parseLeadText('สนใจ s05 สีขาว', models).model).toBe('S05')
    expect(parseLeadText('สนใจ 7X', models).model).toBe('7X')
    expect(parseLeadText('สนใจ BMW X5', ['X', 'BMW X5']).model).toBe('BMW X5')
  })
})

describe('รุ่นไม่บอกปี (v1.0.2776)', () => {
  it('ใช้ปีล่าสุด ไม่ใช่ตัวแรกในรายการ', () => {
    const M = ['S07 (2024)', 'S07 (2026)', 'S05']
    expect(parseLeadText('สนใจ S07 ครับ', M).model).toBe('S07 (2026)')
    expect(parseLeadText('สนใจ S07 (2024) ครับ', M).model).toBe('S07 (2024)')
  })
})
