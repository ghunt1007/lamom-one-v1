// (v1.0.3136) ค่าไฟชาร์จทุกรุ่น · รุ่นไหนค่าไฟถูกสุด · "ตอบลูกค้าที่บอกว่าแพง"
import { describe, it, expect } from 'vitest'
import { parseRankPick, rankPick } from './carPick.js'
import { isDraftAsk } from './draftTemplates.js'

describe('v1.0.3136', () => {
  it('parses', () => {
    expect(parseRankPick('ค่าไฟชาร์จต่อเดือนเท่าไหร่')).toMatchObject({ by: 'elec', list: true })
    expect(parseRankPick('รุ่นไหนค่าไฟถูกสุด')?.by).toBe('elec')
    expect(parseRankPick('รุ่นไหนราคาถูกสุด')?.by).toBe('cheap')
    expect(parseRankPick('ค่าไฟต่อเดือนเท่าไหร่')).toBeNull() // ค่าไฟร้าน
    expect(isDraftAsk('ตอบลูกค้าที่บอกว่าแพง')).toBe(true)
  })
  it('ranks per km', () => {
    const r = rankPick({ by: 'elec', list: true, all: true }, [{ brand: 'A', model: 'X1', battery: '60', range: 500, price: 1 }, { brand: 'A', model: 'Y2', battery: '80', range: 400, price: 1 }])
    expect(r.text.split('\n')[1]).toContain('X1 — 0.66 บาท/กม.')
  })
})
