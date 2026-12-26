import { describe, it, expect } from 'vitest'
import { VEHICLES } from '../data/vehicleList.js'
import { parseModelSpec, modelAnswer, worryLines } from './modelQuestions.js'

describe('v1.0.3237 ระยะวิ่ง BEV กับ REEV ไม่ปนกัน', () => {
  it('S05 บอกช่วง BEV แยกจาก REEV', () => {
    for (const q of ['S05 วิ่งได้กี่กิโล', 'S05 แบตเท่าไหร่']) {
      const spec = parseModelSpec(q, VEHICLES)
      const text = modelAnswer(spec, VEHICLES).text
      expect(text, q).not.toContain('170–550')
      expect(text, q).toContain('450–550 กม. (รุ่น REEV/PHEV โหมดไฟฟ้า 170 กม.')
    }
  })
  it('(v1.0.3238) ขับวันละ…คิดจากระยะของ BEV ไม่ใช่ REEV', () => {
    const text = JSON.stringify(worryLines('ขับวันละ 100 กม. ไหวไหม', 'S05', VEHICLES))
    expect(text).toContain('80% ของ 450 กม.')
  })
})
