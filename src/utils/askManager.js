// (v1.0.2753) บันทึกเอง ถ้าสิทธิ์ไม่ถึง → ส่งคำขอให้ผู้จัดการยืนยัน (คิวรออนุมัติ + กระดิ่ง + LINE เจ้าของ)
import { createDoc, updateDocData, readDoc } from '../core/db.js'
import { getState } from '../core/store.js'
import { myEffectiveCompanyId } from '../core/companyScope.js'
import { notifyTeam } from './teamNotify.js'
import { myName } from './myName.js'
import { syncFinBooking } from './finBookingSync.js'
import { todayBangkok } from './format.js'
import { HANDOFF_COL, handoffRecord, handoffNotice, performHandoff, isDenied, kindOfCol } from './docHandoff.js'

export async function askManager(item, { title = '', aiDocId = '' } = {}) {
  const rec = handoffRecord(item, { by: String(myName() || '').trim(), byUid: getState('user')?.uid || '', title, aiDocId, companyId: myEffectiveCompanyId() ?? null, today: todayBangkok() })
  const id = await createDoc(HANDOFF_COL, rec)
  notifyTeam({ ...handoffNotice(rec), apprRef: `${HANDOFF_COL}/${id}` }).catch(() => {})
  return id
}

// คืน 'saved' หรือ 'asked' · error อื่น (เน็ตหลุด) โยนต่อให้หน้าเรียกบอกเอง
export async function saveOrAsk(col, id, data, { label, before = {}, followup, title, aiDocId } = {}) {
  try {
    await updateDocData(col, id, data)
    if (col === 'finance_applications' && data?.status) await syncFinBooking(id, data.status)
    return 'saved'
  } catch (e) {
    if (!isDenied(e) || !kindOfCol(col)) throw e
    await askManager({ kind: kindOfCol(col), id, data, before, label, ...(followup ? { followup } : {}) }, { title, aiDocId })
    return 'asked'
  }
}
export const ASKED_TEXT = '⏳ ส่งให้ผู้จัดการยืนยันแล้ว — ยืนยันเมื่อไหร่จะแจ้งกลับ'

export const performRequest = req => performHandoff(req, { create: createDoc, update: updateDocData, load: readDoc, finBooking: (id, st) => syncFinBooking(id, st) })
