import { describe, it, expect } from 'vitest'
import { salesPhraseRewrite as r } from './salesPhrase.js'
import { variantIn, thaiCarWords, storeModel } from './variantPick.js'
import { parsePaySpec } from './payQuestions.js'
import { pickVariant } from './quoteLineCmd.js'
import { findModels, parseModelSpec, modelAnswer } from './modelQuestions.js'
import { VEHICLES as V } from '../data/vehicleList.js'
describe('v1.0.2895 รุ่นย่อย', () => {
  it.each([['S05 max', 'BEV MAX', 899000], ['S05 แม็กซ์ ดาวน์ 20%', 'BEV MAX', 899000], ['S05 max long range', 'BEV MAX Long Range', 999000], ['S05 BEV MAX Long Range', 'BEV MAX Long Range', 999000], ['S05 reev', 'REEV PLUS', 949000], ['S05 reev max', 'REEV MAX', 999000], ['S05 plus', 'BEV PLUS', 849000], ['S05', 'BEV LITE', 799000], ['S05 ลด 20000 ดาวน์ 20% 72 งวด', 'BEV LITE', 799000]])('%s', (t, name, price) => {
    expect(pickVariant(V, 'S05', t).variant).toBe(name); expect(parsePaySpec(`ผ่อน ${t}`, V).price).toBe(t.includes('ลด') ? price - 20000 : price)
  })
  it('AION / Jaecoo', () => {
    expect(pickVariant(V, 'AION V', 'aion v 620').price).toBe(899900); expect(pickVariant(V, 'AION V', 'aion v 60 งวด').price).toBe(799900)
    expect(findModels('ราคา jaecoo 6', V)).toEqual(['6 EV']); expect(findModels('jaecoo 5', V)).toEqual(['5 EV']); expect(parsePaySpec('ผ่อน jaecoo 6 4wd', V).price).toBe(1049000)
    expect(variantIn('S07 long range', V.filter(v => v.model === 'S07 (2024)'))?.variant).toBe('L Long Range'); expect(storeModel('6 EV', V)).toBe('JAECOO 6 EV'); expect(storeModel('S05', V)).toBe('S05')
  })
  it('ราคารุ่นย่อย', () => expect(modelAnswer(parseModelSpec('ราคา S05 max', V), V).text).toContain('👉 Deepal S05\nBEV MAX ฿899,000'))
  it('ชื่อไทย', () => {
    expect(thaiCarWords('ผ่อน เจคู 6')).toBe('ผ่อน Jaecoo 6'); expect(thaiCarWords('ราคา ไอออน วี')).toBe('ราคา AION V'); expect(thaiCarWords('วิภาสนใจ ดีพอล เอส05')).toBe('วิภาสนใจ Deepal S05'); expect(thaiCarWords('คุณไอออนโทรมา')).toBe('คุณไอออนโทรมา'); expect(thaiCarWords('วิภาไม่รับสาย')).toBe('วิภาไม่รับสาย')
  })
  it.each([['ยื่น TTB ให้วิภาแล้ว', 'ยื่นไฟแนนซ์ วิภา TTB'], ['วิภาผ่าน TTB ดอก 2.29', 'วิภาไฟแนนซ์ผ่านแล้ว TTB ดอก 2.29'], ['ไฟแนนซ์วิภาไม่ผ่าน ขอคนค้ำ', 'วิภาไฟแนนซ์ไม่ผ่าน ขอคนค้ำ'], ['โทรหาวิภาอีกที 5 มกรา', 'นัด วิภา 5/1'], ['แถมฟิล์มกับพรมให้วิภา', 'จด วิภา แถมฟิล์มกับพรม'], ['รับลูกค้าหน้าร้าน อนันต์ 0866667777 ดู S05', 'ลูกค้าใหม่ อนันต์ 0866667777 ดู S05 walk in']])('%s', (a, b) => expect(r(a)).toBe(b))
})
