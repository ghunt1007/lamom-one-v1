import { describe, it, expect } from 'vitest'
import { imageLines } from './showImage.js'
describe('v1.0.2158 share card as image', () => {
  it('builds lines with shop header and contact footer', () => {
    const card = { title: 'S07', sub: 'สำหรับคุณวิภา', big: { label: 'ผ่อน', value: '฿1' }, rows: [['ราคา', '฿2'], ['สุทธิ', '฿3', 'strong']], gifts: ['ฟิล์ม'], table: { title: 'ดาวน์', rows: [['10%', '฿4', 'cur']] }, note: 'n' }
    const l = imageLines(card, { shop: 'ร้าน', shopPhone: '02-000-0000', seller: 'กอล์ฟ' })
    expect(l.map(x => x.k)).toEqual(['shop', 'title', 'sub', 'big', 'row', 'row', 'gift', 'head', 'row', 'note', 'foot'])
    expect(l.at(-1).t).toBe('ติดต่อ กอล์ฟ · 📞 02-000-0000')
    expect(l[8].s).toBe('cur')
  })
  it('no shop/contact → no header/footer', () => {
    expect(imageLines({ title: 'x', rows: [] }).map(x => x.k)).toEqual(['title'])
  })
})
