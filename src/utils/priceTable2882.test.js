import { describe, it, expect } from 'vitest'
import { accTableFromText as A, commTableFromText as C, accCat } from './priceTable.js'
import { parseDocReply } from './docReader.js'
import { leadTableFromText } from './leadTable.js'
import { carTableFromText } from './carTable.js'
const N = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1)).join('\n')

describe('v1.0.2882 ใบราคาของแต่งยาว', () => {
  const txt = `=== ชีต: ราคาของแต่ง ===\nใบราคาของแต่ง 2570\nลำดับ | รายการ | รุ่นรถ | ราคาทุน | ราคาขาย\n${N(150, i => `${i} | ฟิล์มกรองแสงรุ่น ${i} | S07 | ${i * 100} | ${(i * 100 + 500).toLocaleString('en-US')}`)}\nรวม | | | | 99999`
  it('ครบทุกแถว', () => {
    const r = parseDocReply(JSON.stringify(A(txt, { fileName: 'ราคาของแต่ง.xlsx' })))
    expect(r.category).toBe('accessory_list'); expect(r.accs).toHaveLength(150)
    expect(r.accs[149]).toMatchObject({ name: 'ฟิล์มกรองแสงรุ่น 150', price: 15500, cost: 15000, cat: 'protect', model: 'S07' })
  })
  it('ไม่ใช่ใบราคา = ให้ AI อ่าน', () => {
    expect(A(txt.split('\n').slice(0, 20).join('\n'))).toBeNull()
    expect(A(txt.replace('ราคาทุน', 'จำนวน'))).toBeNull()
    expect(A(`รายการ | ราคา\n${N(60, i => `ค่าอะไหล่ ${i} | 500`)}`, { fileName: 'บิล.xlsx' })).toBeNull()
  })
  it('หมวด', () => { expect(accCat('Wall Charger 7kW')).toBe('charging'); expect(accCat('ล้อแม็ก 19')).toBe('exterior'); expect(accCat('กล้องหน้ารถ')).toBe('comfort') })
})
describe('v1.0.2882 ใบแจ้งค่าคอม', () => {
  const T = (head, row) => `${head}\n${N(140, row)}`
  it('ยอดตรงทุกแถว', () => {
    const t = T('ลำดับ,ชื่อลูกค้า,รุ่น,เซลส์,ค่าคอมมิชชั่น', i => `${i},ลูกค้า ${i},S07,สมชาย,"${(5000 + i).toLocaleString('en-US')}"`)
    expect(leadTableFromText(t) || carTableFromText(t)).toBeNull()
    const r = parseDocReply(JSON.stringify(C(t)))
    expect(r.category).toBe('commission_list'); expect(r.cars).toHaveLength(140); expect(r.cars[139]).toMatchObject({ custName: 'ลูกค้า 140', amount: 5140, sales: 'สมชาย' })
  })
  it('หลายช่องเงินใช้ช่องรวม · ไม่มีช่องรวม/มียอดหัก = ให้ AI', () => {
    expect(C(T('ชื่อลูกค้า,คอมขาย,คอมไฟแนนซ์,รวม', i => `ก${i},100,50,150`)).cars[0].amount).toBe(150)
    expect(C(T('ชื่อลูกค้า,คอมขาย,คอมไฟแนนซ์', i => `ก${i},100,50`))).toBeNull()
    expect(C(T('ชื่อลูกค้า,ค่าคอม,หัก ณ ที่จ่าย,สุทธิ', i => `ก${i},100,3,97`))).toBeNull()
    expect(C(T('ชื่อลูกค้า,เบอร์,รุ่น', i => `ก${i},08${i},S07`))).toBeNull()
  })
})
