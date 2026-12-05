// (v1.0.1783) 💰 ขออนุมัติส่วนลด — ข้อความแจ้งเตือน (ส่งขอ → ผู้จัดการ · อนุมัติ/ปฏิเสธ → เซลส์ที่ขอ) + สรุปรายการรออนุมัติ
// ฟังก์ชันล้วน ใช้ได้ทั้งแอปและ worker
const baht = n => '฿' + (Number(n) || 0).toLocaleString('en-US')
const pct = n => (Number(n) || 0).toFixed(1).replace(/\.0$/, '') + '%'

export function discountNotice(n = {}) {
  const what = `${n.customer || 'ลูกค้า'}${n.model ? ' · ' + n.model : ''} ส่วนลด ${baht(n.discount)} (${pct(n.discPct)})`
  const link = '/crm/price-negotiation'
  if (n.status === 'approved' || n.status === 'rejected') {
    const ok = n.status === 'approved'
    return {
      type: 'approval', link,
      title: `${ok ? '✅ อนุมัติ' : '❌ ไม่อนุมัติ'}ส่วนลด: ${what}`,
      body: `${ok ? 'อนุมัติ' : 'ไม่อนุมัติ'}โดย ${n.approver || 'ผู้จัดการ'} · ราคาที่เสนอ ${baht(n.offerPrice)}`,
      names: n.sales ? [String(n.sales).trim()] : [], uids: n.salesUid ? [n.salesUid] : [], roles: [],
    }
  }
  return {
    type: 'approval', link,
    title: `💰 ขออนุมัติส่วนลด: ${what}`,
    body: `จาก ${n.sales || 'เซลส์'} · ราคา List ${baht(n.listPrice)} → เสนอ ${baht(n.offerPrice)}`,
    roles: ['manager'], names: [], uids: [],
  }
}

// รายการรออนุมัติ (เก่าสุดก่อน) — ใช้ในศูนย์บัญชาการ / ประชุมเช้า / LINE
export function pendingDiscounts(rows = []) {
  return (rows || []).filter(n => n && !n.deleted && n.status === 'pending')
    .sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')))
}
export function pendingDiscountText(rows = [], { max = 8 } = {}) {
  const p = pendingDiscounts(rows)
  if (!p.length) return ''
  return [`💰 รออนุมัติส่วนลด ${p.length} รายการ`, ...p.slice(0, max).map(n => `• ${n.customer || '-'}${n.model ? ' · ' + n.model : ''} ${baht(n.discount)} (${pct(n.discPct)}) · ${n.sales || '-'}`), ...(p.length > max ? [`… อีก ${p.length - max} รายการ`] : [])].join('\n')
}
