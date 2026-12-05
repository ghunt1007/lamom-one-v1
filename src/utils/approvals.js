// (v1.0.1786) 📥 รออนุมัติทั้งหมดในที่เดียว (ผู้จัดการ/เจ้าของ) — ส่วนลด · ลา · OT · เบิกเงิน · เบิกค่าใช้จ่าย · คืนเงินจอง · เงินสดย่อย
// ฟังก์ชันล้วน: นับรายการ status 'pending' ของแต่ละแหล่ง ใช้ทั้งศูนย์บัญชาการ (แอป) และ LINE (worker)
export const APPROVAL_SOURCES = [
  { key: 'discount', col: 'price_negotiations', order: 'date', icon: '💰', label: 'ส่วนลด', path: '/crm/price-negotiation' },
  { key: 'refund', col: 'refund_requests', order: 'date', icon: '↩️', label: 'คืนเงินจอง', path: '/finance/refund' },
  { key: 'leave', col: 'leave_requests', order: 'createdAt', icon: '🏖', label: 'ลา', path: '/hr/leave' },
  { key: 'ot', col: 'overtime_records', order: 'date', icon: '⏱', label: 'OT', path: '/hr/overtime' },
  { key: 'loan', col: 'staff_loans', order: 'date', icon: '💵', label: 'เบิกเงินล่วงหน้า', path: '/hr/loans' },
  { key: 'expense', col: 'expense_claims', order: 'date', icon: '🧾', label: 'เบิกค่าใช้จ่าย', path: '/hr/expense' },
  { key: 'expappr', col: 'expense_approvals', order: 'submitDate', icon: '📑', label: 'ขออนุมัติค่าใช้จ่าย', path: '/finance/expenses' },
  { key: 'petty', col: 'petty_cash', order: 'time', icon: '🪙', label: 'เงินสดย่อย', path: '/finance/petty-cash' },
]

// data = { discount: [...docs], leave: [...], ... } → [{ ...source, n }] เฉพาะที่มีค้าง
export function approvalCounts(data = {}) {
  return APPROVAL_SOURCES.map(s => ({ ...s, n: (data[s.key] || []).filter(d => d && !d.deleted && d.status === 'pending').length })).filter(s => s.n > 0)
}

export function approvalsText(counts = [], appUrl = '') {
  if (!counts.length) return ''
  const total = counts.reduce((a, c) => a + c.n, 0)
  const u = String(appUrl || '').replace(/\/$/, '')
  return [`📥 รออนุมัติ ${total} รายการ`, ...counts.map(c => `• ${c.icon} ${c.label} ${c.n}${u ? ` — ${u}${c.path}` : ''}`)].join('\n')
}
