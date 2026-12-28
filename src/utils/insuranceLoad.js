// (v1.0.3262) โหลดกรมธรรม์ทุกแหล่งรวมเป็นชุดเดียว (ดู insuranceAll.js) · แหล่งไหนอ่านไม่ได้ก็ใช้ที่เหลือ
import { listDocs, updateDocData } from '../core/db.js'
import { unifyInsurance, insuranceWrite, INS_COLS } from './insuranceAll.js'

export async function listInsurance(opt) {
  const by = { insurance_renewals: 'expiryDate' }
  const got = await Promise.all(INS_COLS.map(c => listDocs(c, [], by[c] || 'endDate', 'asc', 3000).catch(() => null)))
  if (got.every(x => x === null)) throw new Error('อ่านข้อมูลประกันไม่ได้')
  return unifyInsurance(Object.fromEntries(INS_COLS.map((c, i) => [c, got[i] || []])), opt)
}

export const updateInsurance = (row, patch) => updateDocData(...insuranceWrite(row, patch))
