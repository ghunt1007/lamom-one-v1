// (v1.0.3287) ใบเสร็จจากหน้า "สแกนใบเสร็จ" เดิม (expense_receipts) → รายการเบิก (expense_claims) ที่งบกำไรขาดทุนอ่าน
const CAT = [[/น้ำมัน/, 'fuel'], [/เดินทาง|ทางด่วน/, 'transport'], [/ที่พัก/, 'accom'], [/อาหาร|เลี้ยงรับรอง/, 'meals'], [/โทรศัพท์/, 'phone'], [/การตลาด|โฆษณา/, 'marketing'], [/เครื่องเขียน|สำนักงาน/, 'office']]
export function oldReceipts(rows) {
  return (rows || []).filter(r => !r.deleted && !r.claimId && r.status !== 'rejected' && Number(r.amount) > 0).map(r => ({
    id: r.id,
    claim: { staffName: r.staff || '', dept: 'other', cat: CAT.find(([re]) => re.test(r.cat || ''))?.[1] || 'other', desc: [r.vendor, r.note].filter(Boolean).join(' ') || r.cat || 'ใบเสร็จ', amount: Number(r.amount), date: r.date || '',
      status: r.status === 'approved' ? 'approved' : 'pending', approvedBy: r.approvedBy || null, paidDate: null, receipt: true, imageUrl: r.imageUrl || '', receiptId: r.id, companyId: r.companyId || null },
  }))
}
