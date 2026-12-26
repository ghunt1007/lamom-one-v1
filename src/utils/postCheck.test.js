import { describe, it, expect } from 'vitest'
import { checkPost, endDates } from './postCheck.js'

const vehicles = [{ brand: 'ยี่ห้อ', model: 'Test X7 (2026)', price: 999000, year: 2026 }, { brand: 'ยี่ห้อ', model: 'Test X7 (2026)', price: 1099000, year: 2026 }]
const programs = [
  { type: 'brand', title: 'ลดปลายปี', brand: 'ยี่ห้อ', models: ['Test X7'], amount: 50000, dateFrom: '2026-12-01', dateTo: '2026-12-31' },
  { type: 'finance', brand: 'ยี่ห้อ', models: ['Test X7'], rates: [{ rate: 1.99, down: 25, months: 48 }], dateFrom: '2026-12-01', dateTo: '2026-12-31' },
]
const run = (text, date = '2026-12-26') => checkPost({ text, date, programs, vehicles })

describe('ตรวจโพสต์ก่อนลงเพจ', () => {
  it('ตรงกับข้อมูล = ไม่เตือน', () => {
    expect(run('Test X7 ราคา 999,000 บาท ส่วนลด 50,000 ดอกเบี้ย 1.99% ถึง 31 ธ.ค. 69')).toEqual([])
    expect(run('Test X7 เหลือ 949,000 บาท')).toEqual([])
    expect(run('มาทดลองขับ Test X7 กันครับ')).toEqual([])
  })
  it('โปรหมดแล้วในวันที่โพสต์', () => {
    expect(run('โปรแรง Test X7', '2027-01-05')[0]).toContain('ไม่มีแคมเปญ')
    expect(run('Test X7 จองภายใน 31/12/2569', '2027-01-05')[0]).toContain('เลยกำหนด')
  })
  it('ตัวเลขไม่ตรง', () => {
    expect(run('Test X7 ราคา 899,000 บาท')[0]).toContain('ไม่ตรง')
    expect(run('Test X7 ส่วนลด 100,000')[0]).toContain('เกิน')
    expect(run('Test X7 ดอกเบี้ย 0.99%')[0]).toContain('ดอกเบี้ย 0.99%')
  })
  it('อ่านวันหมดเขต', () => {
    expect(endDates('ถึงวันที่ 15 มกราคม 2570', '2026-12-26')).toEqual(['2027-01-15'])
    expect(endDates('หมดเขต 5/1/70', '2026-12-26')).toEqual(['2027-01-05'])
  })
})
