import { describe, it, expect } from 'vitest'
import { checkPost, endDates, postCheckAsk, postCheckReply } from './postCheck.js'
import { parseLineCommand } from '../../workers/daily-report.js'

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

describe('คำสั่งตรวจโพสต์', () => {
  it('แยกข้อความโพสต์ออกมา รวมหลายบรรทัด', () => {
    expect(postCheckAsk('ตรวจโพสต์ โปรแรง Test X7\nราคา 999,000')).toBe('โปรแรง Test X7\nราคา 999,000')
    expect(postCheckAsk('เช็คแคปชั่น: Test X7 มาแล้ววันนี้')).toBe('Test X7 มาแล้ววันนี้')
    expect(postCheckAsk('ตรวจโพสต์')).toBe('')
    expect(postCheckAsk('โพสต์ล่าสุดเมื่อไหร่')).toBe('')
    expect(parseLineCommand('ตรวจโพสต์ โปรแรง Test X7 ราคา 999,000')).toEqual({ type: 'postcheck', text: 'โปรแรง Test X7 ราคา 999,000' })
  })
  it('ข้อความตอบ', () => {
    expect(postCheckReply([], '2026-12-26')).toContain('ไม่พบ')
    expect(postCheckReply(['ก'], '2026-12-26')).toContain('พบ 1 จุด')
  })
})

describe('สเปกในโพสต์', () => {
  const cars = [{ model: 'Test X7 (2026)', price: 999000, year: 2026, range: 485, battery: '66.8 kWh LFP', power: 258 }]
  const run = text => checkPost({ text, date: '2026-12-26', programs: [], vehicles: cars })
  it('ตรง = ไม่เตือน', () => expect(run('Test X7 วิ่งไกลสูงสุด 485 กม. แบต 66.8 kWh 258 แรงม้า ชาร์จ 15 kWh/100')).toEqual([]))
  it('ไม่ตรง = เตือนทีละข้อ', () => {
    const w = run('Test X7 วิ่งได้ 600 กม. แบต 80 kWh 300 แรงม้า')
    expect(w).toHaveLength(3)
    expect(w[0]).toContain('485')
  })
})

describe('ข้อความถึงลูกค้ารายคน', () => {
  it('prices:false ไม่เตือนราคา แต่ยังเตือนโปร', () => {
    const w = checkPost({ text: 'Test X7 ราคา 899,000 บาท ฟรีประกัน', date: '2026-12-26', programs: [], vehicles: [{ model: 'Test X7 (2026)', price: 999000, year: 2026 }], prices: false })
    expect(w).toHaveLength(1)
    expect(w[0]).toContain('ไม่มีแคมเปญ')
  })
})
