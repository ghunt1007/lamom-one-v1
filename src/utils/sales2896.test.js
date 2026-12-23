import { describe, it, expect } from 'vitest'
import { parseLamiCommand, quotePrefill } from './lamiCommands.js'
import { normalizeQuery } from './queryNormalize.js'
import { pickVehicle } from './quoteCopy.js'
import { VEHICLES as V } from '../data/vehicleList.js'
const C = [{ id: 'a', firstName: 'วิภา', lastName: 'ทดสอบ', phone: '0820000000', interestedModel: 'DEEPAL S07' }]
const q = t => quotePrefill(parseLamiCommand(normalizeQuery(t), C, '2026-12-23')[0])
describe('v1.0.2896 LAMI ใบเสนอกรอกครบ', () => {
  it.each([['ออกใบเสนอ วิภา S05 max ลด 20000 ดาวน์ 20% 72 งวด', { interestedModel: 'S05 max', discount: 20000, downPct: 20, term: 72 }], ['ขอใบเสนอ aion v 620 ให้วิภา ดาวน์ 150000', { interestedModel: 'aion v 620', downPayment: 150000 }], ['ออกใบเสนอ วิภา S05', { interestedModel: 'S05' }], ['ออกใบเสนอ วิภา', { interestedModel: 'DEEPAL S07' }]])('%s', (t, want) => expect(q(t)).toMatchObject(want))
  it.each([['S05 max', 'BEV MAX'], ['Deepal S05 BEV MAX Long Range', 'BEV MAX Long Range'], ['aion v 620', '620 Luxury'], ['Jaecoo 6 4wd', 'Long Range 4WD'], ['DEEPAL S05', 'BEV LITE']])('รถ %s', (t, v) => expect(pickVehicle(V, t).variant).toBe(v))
})
