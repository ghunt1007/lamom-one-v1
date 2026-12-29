// (v1.0.3393) รับเงินสดก้อนเดียวตั้งแต่ 2 ล้านบาท ผู้ขายรถยนต์ใหม่ที่เป็นนิติบุคคลต้องรายงาน ปปง. (มาตรา 16(3) แบบ ปปง. 1-05-3 ส่งภายในเดือนถัดไป)
// ที่มา: แนวทางปฏิบัติของสำนักงาน ปปง. และกฎกระทรวง พ.ศ. 2554 · เงินโอนไม่นับ · ไฟล์ล้วน
export const CASH_REPORT = 2_000_000
export const mustReport = (method, amount) => method === 'cash' && Number(amount) >= CASH_REPORT
export const CASH_NOTE = '⚠️ เงินสดตั้งแต่ 2 ล้านบาท ต้องรายงาน ปปง. ภายในเดือนถัดไป ขอสำเนาบัตรลูกค้าเก็บไว้ด้วย'

/** รายการในปฏิทินยื่นภาษี/กฎหมาย ให้ทีมบัญชีเห็นและได้รับการเตือนเหมือนกำหนดอื่น */
export function cashReportEvent(pay, today) {
  const [y, m] = today.split('-').map(Number), due = new Date(Date.UTC(y, m + 1, 0)).toISOString().slice(0, 10), baht = Number(pay.amount).toLocaleString('en-US')
  return { title: `รายงาน ปปง. รับเงินสด ${baht} บาท`, category: 'ใบอนุญาต', dueDate: due, responsible: 'ฝ่ายบัญชี', status: 'pending', companyId: pay.companyId || null,
    desc: `${pay.customer} จ่ายเงินสด ${baht} บาท วันที่ ${today.split('-').reverse().map((v, i) => i === 2 ? +v + 543 : v).join('/')} ใช้แบบ ปปง. 1-05-3 เก็บสำเนารายงานไว้อย่างน้อย 5 ปี ถ้าไม่แน่ใจโทรถาม ปปง. ก่อนส่ง` }
}
