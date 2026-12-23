// (v1.0.2752) เอกสารที่เซลส์โยน แต่กฎความปลอดภัยให้ผู้จัดการเป็นคนยืนยัน (firestore.rules)
//   kb    = เก็บเข้าคลังความรู้ให้ LAMI จำ      (ผู้จัดการขึ้นไป)
//   fin   = ผลอนุมัติ/ไม่อนุมัติไฟแนนซ์          (การเงิน หรือผู้จัดการขึ้นไป)
//   trade = แก้รถเทิร์นที่มีอยู่แล้ว / ยกเลิก     (ผู้จัดการขึ้นไป)
// เดิมบันทึกไม่ผ่านแล้วเงียบ เซลส์เข้าใจว่าเก็บแล้ว → ตอนนี้ส่งเป็นคำขอให้ผู้จัดการแตะยืนยันครั้งเดียว
export const isDenied = e => /permission-denied|insufficient permissions/i.test(`${e?.code || ''} ${e?.message || ''}`)

export const HANDOFF_ICON = { kb: '🧠', fin: '🏦', trade: '🔄' }

// คำขอเก็บใน manager_requests (1 เรื่อง = 1 เอกสาร) → เข้าคิว "รออนุมัติ" เดียวกับส่วนลด/ลา: กระดิ่ง ศูนย์บัญชาการ และ LINE
export const HANDOFF_COL = 'manager_requests'
export const targetCol = kind => ({ kb: 'kb_articles', fin: 'finance_applications', trade: 'trade_ins' }[kind] || '')
export const kindOfCol = col => ({ kb_articles: 'kb', finance_applications: 'fin', trade_ins: 'trade' }[col] || '')
export function handoffRecord(x, { by = '', byUid = '', title = '', aiDocId = '', companyId = null, today = '' } = {}) {
  return { kind: x.kind, label: x.label || '', targetId: x.id || '', data: x.data || {}, before: x.before || {}, ...(x.followup ? { followup: x.followup } : {}), title, aiDocId, by, byUid, status: 'pending', date: today, companyId }
}
export function handoffNotice(rec = {}) {
  return { type: 'approval', title: `📝 ขอให้ผู้จัดการยืนยัน: ${rec.by || 'ทีมขาย'}`, body: [`${HANDOFF_ICON[rec.kind] || ''} ${rec.label}`.trim(), handoffDetail(rec), rec.title && `จากเอกสาร: ${rec.title}`].filter(Boolean).join('\n'), link: '/crm/command', roles: ['manager'] }
}

// คำขอมาจากเอกสารที่พนักงานเขียนได้ แต่ตอนยืนยันเขียนด้วยสิทธิ์ผู้จัดการ → รับเฉพาะช่องที่เกี่ยว และโชว์ค่าจริงที่จะถูกเขียน
const FIELDS = {
  kb: ['title', 'cat', 'author', 'views', 'helpful', 'updated', 'content', 'excerpt', 'aiDocId', 'validTo', 'companyId', 'deleted', 'deletedAt'],
  fin: ['status', 'approvedDate', 'rejectedDate', 'loanAmount', 'monthlyPayment', 'tenure', 'rate', 'downPayment', 'note', 'bank'],
  trade: ['oldCar', 'plate', 'mileage', 'customerId', 'offerPrice', 'marketPrice', 'outstandingLoan', 'payoffUntil', 'grade', 'accidentHistory', 'checklist', 'status', 'deleted', 'deletedAt'],
}
const only = (kind, data) => Object.fromEntries(Object.entries(data || {}).filter(([k]) => FIELDS[kind].includes(k)))
const baht = n => `${Number(n).toLocaleString('en-US')} บาท`
export function handoffDetail(x = {}) {
  const d = x.data || {}
  if (x.kind === 'kb') return d.deleted ? 'ลบความรู้นี้ (LAMI เลิกใช้ตอบ)' : d.excerpt || ''
  if (x.kind === 'fin') return [{ approved: 'อนุมัติ', rejected: 'ไม่อนุมัติ' }[d.status], d.loanAmount > 0 && `ยอดจัด ${baht(d.loanAmount)}`, d.monthlyPayment > 0 && `งวดละ ${baht(d.monthlyPayment)}`, d.tenure > 0 && `${d.tenure} งวด`].filter(Boolean).join(' · ')
  if (x.kind === 'trade') return d.deleted ? 'ลบรายการนี้' : [d.oldCar, d.plate, d.offerPrice > 0 && `เสนอรับซื้อ ${baht(d.offerPrice)}`].filter(Boolean).join(' · ')
  return ''
}

// อนุมัติแล้ว → เขียนข้อมูลจริง ก่อนเปลี่ยนสถานะคำขอ (เขียนไม่ผ่าน = โยน error คำขอยังค้างให้กดใหม่)
// คืน { done, line } · done=false = ข้อมูลปลายทางเปลี่ยนไปแล้วระหว่างรอ ไม่เขียนทับ
export async function performHandoff(req, { create, update, load, finBooking }) {
  const { kind, targetId } = req
  if (!FIELDS[kind]) return { done: false, line: 'ℹ️ คำขอแบบนี้ทำอัตโนมัติไม่ได้' }
  const data = only(kind, req.data)
  let saved
  if (kind === 'kb' && !targetId) {
    saved = { kbId: await create('kb_articles', data) }
    if (!saved.kbId) throw new Error('kb')
  } else {
    const row = targetId ? await load(targetCol(kind), targetId) : null
    if (!row || row.deleted) return { done: false, line: 'ℹ️ ไม่พบรายการนี้แล้ว — ไม่ได้เปลี่ยนอะไร' }
    if (['status', 'offerPrice'].some(k => k in (req.before || {}) && String(row[k] || '') !== String(req.before[k] || ''))) return { done: false, line: 'ℹ️ รายการนี้มีคนแก้ไปแล้วระหว่างรอ — ไม่ได้เขียนทับ' }
    await update(targetCol(kind), targetId, data)
    if (kind === 'fin') {
      let followupId = ''
      if (req.followup) { try { followupId = await create('followups', req.followup) || '' } catch { /* นัดโทรพลาดได้ ผลไฟแนนซ์บันทึกแล้ว */ } }
      const fb = finBooking && data.status ? await Promise.resolve(finBooking(targetId, data.status)).catch(() => null) : null // (v1.0.2781) ช่องไฟแนนซ์ในใบจอง
      saved = { finResult: { id: targetId, before: req.before || {}, followupId, ...(fb?.undo ? { booking: fb.undo } : {}) } }
    }
  }
  // ให้ปุ่ม "ยกเลิกการบันทึก" ของเอกสารต้นทางย้อนรายการนี้ได้ด้วย
  if (saved && req.aiDocId) { try { const d = await load('ai_documents', req.aiDocId); if (d) await update('ai_documents', req.aiDocId, { savedTo: { ...(d.savedTo || {}), ...saved } }) } catch { /* ข้าม */ } }
  return { done: true, line: `${HANDOFF_ICON[kind]} ${req.label}` }
}
