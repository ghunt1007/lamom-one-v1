// สถานะใบงานซ่อม: ข้อมูลเก่าสะกดหลายแบบ แปลงเป็นคำเดียวก่อนใช้
const KNOWN = ['waiting', 'checkin', 'diagnosing', 'inprogress', 'waiting_parts', 'qc', 'done', 'delivered']
const JOB_STATUS_ALIAS = { in_progress: 'inprogress', 'in-progress': 'inprogress', working: 'inprogress', 'กำลังซ่อม': 'inprogress', pending: 'waiting', received: 'checkin', 'checked_in': 'checkin', 'check-in': 'checkin', diagnosis: 'diagnosing', ready: 'done', open: 'waiting', 'รอรับรถ': 'waiting', 'รออะไหล่': 'waiting_parts', completed: 'done', complete: 'done', closed: 'done', 'เสร็จแล้ว': 'done', 'ส่งคืนแล้ว': 'delivered' }
export function normJobStatus(s) { return KNOWN.includes(s) ? s : (JOB_STATUS_ALIAS[String(s || '').trim().toLowerCase()] || JOB_STATUS_ALIAS[String(s || '').trim()] || s) }
