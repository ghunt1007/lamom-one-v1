import { describe, it, expect } from 'vitest'
import { normTiers, tierFor, tiersError } from './referralTiers.js'
import { startCars } from './shopModels.js'
import { VEHICLES, DEALER_BRANDS } from '../data/vehicleList.js'

describe('v1.0.3278', () => {
  it('ระดับรางวัลแนะนำเพื่อน', () => {
    const t = normTiers({ tiers: [{ name: 'ทอง', min: 5, reward: 3000 }, { name: 'เงิน', min: 2, reward: 1000 }, { name: '', min: 1, reward: 5 }, { name: 'x', min: 1.5, reward: 5 }] })
    expect(t.map(x => x.name)).toEqual(['เงิน', 'ทอง']); expect(normTiers(null)).toEqual([])
    expect(tierFor(t, 1)).toBeNull(); expect(tierFor(t, 4).name).toBe('เงิน'); expect(tierFor(t, 9).name).toBe('ทอง')
    const r = (name, min, reward) => ({ name, min, reward })
    expect(tiersError([r('ก', '1', '0'), r('', '', '')])).toBe(''); expect(tiersError([r('ก', '1', '')])).toContain('ให้ครบ'); expect(tiersError([r('ก', '1', '5'), r('ข', '1', '6')])).toContain('ซ้ำ')
  })
  it('เปิดหน้าเทียบรถแล้วขึ้นรุ่นที่ร้านขาย คนละรุ่น', () => {
    const c = startCars(VEHICLES, 3)
    expect(c).toHaveLength(3); expect(c.every(v => DEALER_BRANDS.includes(v.brand.toLowerCase()))).toBe(true); expect(new Set(c.map(v => v.model)).size).toBe(3)
    expect(startCars([{ id: 1, brand: 'X', price: 5 }], 2)).toHaveLength(1)
  })
})
