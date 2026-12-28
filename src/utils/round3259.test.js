import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { weekDatesOf } from './format.js'
import { addMonthsYmd } from './nextService.js'

const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(`${d}/${e.name}`) : /\.js$/.test(e.name) && !/test|changelog/.test(e.name) ? [`${d}/${e.name}`] : [])

describe('v1.0.3259 วันที่ตรงปฏิทินไทย', () => {
  it('สัปดาห์เริ่มวันจันทร์ และวันอาทิตย์ยังอยู่สัปดาห์เดิม', () => {
    expect(weekDatesOf('2026-12-27')).toEqual(['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'])
    expect(weekDatesOf('2026-12-28')[0]).toBe('2026-12-28')
    expect(weekDatesOf('2026-12-27', 1)[6]).toBe('2027-01-03')
  })
  it('บวกเดือนจากวันที่ 31 ไม่ข้ามเดือน', () => {
    expect(addMonthsYmd('2027-01-31', 1)).toBe('2027-02-28')
    expect(addMonthsYmd('2026-12-31', -1)).toBe('2026-11-30')
  })
  it('ไม่มีหน้าไหนเลื่อนเดือนจากวันนี้ตรง ๆ (วันที่ 29–31 ได้เดือนผิด) หรือเซฟวันที่แบบ UTC', () => {
    const bad = walk('src/pages').flatMap(f => readFileSync(f, 'utf8').split('\n').filter(l => !/^\s*(\/\/|<!--)/.test(l) &&
      (/new Date\((now)?\)[;)].*setMonth\([a-zA-Z]+\.getMonth\(\)/.test(l) && !/-01'/.test(l) || /new Date\(\)\.toISOString\(\)\.slice\(0, ?10\)/.test(l.replace(/\/\/.*/, '')))).map(l => f + ': ' + l.trim().slice(0, 120)))
    expect(bad.filter(x => !/WinBack/.test(x))).toEqual([])
  })
})
