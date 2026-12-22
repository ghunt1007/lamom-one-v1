// (v1.0.2752) เอกสารที่เซลส์โยน แต่กฎความปลอดภัยให้ผู้จัดการเป็นคนยืนยัน (firestore.rules)
//   kb    = เก็บเข้าคลังความรู้ให้ LAMI จำ      (ผู้จัดการขึ้นไป)
//   fin   = ผลอนุมัติ/ไม่อนุมัติไฟแนนซ์          (การเงิน หรือผู้จัดการขึ้นไป)
//   trade = แก้รถเทิร์นที่มีอยู่แล้ว / ยกเลิก     (ผู้จัดการขึ้นไป)
// เดิมบันทึกไม่ผ่านแล้วเงียบ เซลส์เข้าใจว่าเก็บแล้ว → ตอนนี้ฝากไว้ใน ai_documents.needOk ให้ผู้จัดการแตะยืนยันครั้งเดียว
export const isDenied = e => /permission-denied|insufficient permissions/i.test(`${e?.code || ''} ${e?.message || ''}`)

export const HANDOFF_ICON = { kb: '🧠', fin: '🏦', trade: '🔄' }

export function canConfirm(kind, { manager = false, finance = false } = {}) {
  return manager || (kind === 'fin' && finance)
}

// เอกสารที่คนนี้ยืนยันได้ → [{ doc, items: [{ i, ...item }] }]
export function docsToConfirm(docs = [], who = {}) {
  return (docs || []).filter(d => d && !d.deleted && Array.isArray(d.needOk))
    .map(doc => ({ doc, items: doc.needOk.map((x, i) => ({ ...x, i })).filter(x => canConfirm(x.kind, who)) }))
    .filter(x => x.items.length)
}

export function handoffNotice(items = [], { by = '', title = '', docId = '' } = {}) {
  if (!items.length) return null
  const fin = items.some(x => x.kind === 'fin')
  return {
    title: `📥 รอยืนยันเอกสารจาก${by || 'ทีมขาย'}`,
    body: [title, ...items.map(x => `${HANDOFF_ICON[x.kind] || '•'} ${x.label}`)].filter(Boolean).join('\n'),
    link: `/ai/doc-reader?ok=${encodeURIComponent(docId)}`,
    roles: fin ? ['manager', 'finance'] : ['manager'],
  }
}

// คำขอมาจากเอกสารที่พนักงานเขียนได้ แต่ตอนยืนยันเขียนด้วยสิทธิ์ผู้จัดการ → รับเฉพาะช่องที่เกี่ยว และโชว์ค่าจริงที่จะถูกเขียน
const FIELDS = {
  kb: ['title', 'cat', 'author', 'views', 'helpful', 'updated', 'content', 'excerpt', 'aiDocId', 'validTo', 'companyId'],
  fin: ['status', 'approvedDate', 'rejectedDate', 'loanAmount', 'monthlyPayment', 'tenure', 'rate', 'downPayment', 'note', 'bank'],
  trade: ['oldCar', 'plate', 'mileage', 'customerId', 'offerPrice', 'marketPrice', 'outstandingLoan', 'grade', 'status', 'deleted', 'deletedAt'],
}
const only = (kind, data) => Object.fromEntries(Object.entries(data || {}).filter(([k]) => FIELDS[kind].includes(k)))
const baht = n => `${Number(n).toLocaleString('en-US')} บาท`
export function handoffDetail(x = {}) {
  const d = x.data || {}
  if (x.kind === 'kb') return d.excerpt || ''
  if (x.kind === 'fin') return [{ approved: 'อนุมัติ', rejected: 'ไม่อนุมัติ' }[d.status], d.loanAmount > 0 && `ยอดจัด ${baht(d.loanAmount)}`, d.monthlyPayment > 0 && `งวดละ ${baht(d.monthlyPayment)}`, d.tenure > 0 && `${d.tenure} งวด`].filter(Boolean).join(' · ')
  if (x.kind === 'trade') return d.deleted ? 'ลบรายการนี้' : [d.oldCar, d.plate, d.offerPrice > 0 && `เสนอรับซื้อ ${baht(d.offerPrice)}`].filter(Boolean).join(' · ')
  return ''
}

// ผู้จัดการกดยืนยัน 1 รายการ → เขียนข้อมูลจริง · คืน { savedTo, line }
// ผลไฟแนนซ์: ถ้าใบยื่นถูกเปลี่ยนสถานะไปแล้วระหว่างรอ ไม่เขียนทับ (รถเทิร์นที่มีคนใส่ราคาแล้วก็เช่นกัน)
export async function confirmHandoff(item, { createDoc, updateDocData, load }) {
  if (!FIELDS[item.kind]) return { savedTo: {}, line: '' }
  const data = only(item.kind, item.data)
  if (item.kind === 'kb') return { savedTo: { kbId: await createDoc('kb_articles', data) }, line: '🧠 LAMI จำไว้แล้ว' }
  if (item.kind === 'fin') {
    const app = await load('finance_applications', item.id)
    if (!app || app.deleted) return { savedTo: {}, line: 'ℹ️ ไม่พบใบยื่นไฟแนนซ์นี้แล้ว — ไม่ได้เปลี่ยนอะไร' }
    if ((app.status || '') !== (item.before?.status || '')) return { savedTo: {}, line: 'ℹ️ ใบยื่นนี้มีคนเปลี่ยนสถานะไปแล้ว — ไม่ได้เขียนทับ' }
    await updateDocData('finance_applications', item.id, data)
    let followupId = ''
    if (item.followup) { try { followupId = await createDoc('followups', item.followup) } catch { /* นัดโทรพลาดได้ ผลไฟแนนซ์บันทึกแล้ว */ } }
    return { savedTo: { finResult: { id: item.id, before: item.before || {}, followupId } }, line: `🏦 ${item.label}` }
  }
  const row = await load('trade_ins', item.id)
  if (!row || row.deleted) return { savedTo: {}, line: 'ℹ️ ไม่พบรถเทิร์นรายการนี้แล้ว — ไม่ได้เปลี่ยนอะไร' }
  if (data.offerPrice > 0 && Number(row.offerPrice) > 0) return { savedTo: {}, line: `ℹ️ รถเทิร์นคันนี้มีราคาเสนอ ${baht(row.offerPrice)} อยู่แล้ว — ไม่ได้เขียนทับ` }
  await updateDocData('trade_ins', item.id, data)
  return { savedTo: {}, line: `🔄 ${item.label}` }
}
