// ใช้แทนป้ายสถานะ/ประเภทที่ไม่รู้จัก (ข้อมูลเก่าหรือกรอกไม่ครบ) — แถวเดียวเสียจะได้ไม่ทำให้ทั้งหน้าเปิดไม่ขึ้น
export const UNKNOWN_STATUS = Object.freeze({ label: 'ไม่ระบุ', icon: '•', color: 'secondary', bg: 'var(--text-muted)', textColor: '#fff', desc: '' })
