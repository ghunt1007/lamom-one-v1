// (v1.0.3338) กองทุนสงเคราะห์ลูกจ้าง — เริ่มหัก 1 ม.ค. 2570 (พ.ร.ฎ. ลงราชกิจจาฯ 22 ต.ค. 2569)
// ลูกจ้างและนายจ้างฝ่ายละ 0.25% ของค่าจ้าง ไม่มีเพดาน ถึงสิ้นปี 2574 · ตั้งแต่ ม.ค. 2575 ฝ่ายละ 0.5% · นำส่งภายในวันที่ 15 เดือนถัดไป
// ใช้กับกิจการที่มีลูกจ้าง 10 คนขึ้นไป (รวมทดลองงานและรายวัน) · คนที่เป็นสมาชิกกองทุนสำรองเลี้ยงชีพแล้วไม่ต้องหัก
// ถ้ากฎหมายเปลี่ยนอีก แก้ตาราง EWF_RATES ที่เดียว
export const EWF_START = '2027-01'
export const EWF_MIN_STAFF = 10
export const EWF_RATES = [['2032-01', 0.005], [EWF_START, 0.0025]] // [เดือน ค.ศ. ที่เริ่มใช้, อัตราฝ่ายละ]
export const ewfRate = month => (EWF_RATES.find(([from]) => String(month || '') >= from) || [0, 0])[1]
export const ewfEmployee = (wage, month) => Math.round(Math.max(0, Number(wage) || 0) * ewfRate(month) * 100) / 100
/** setting = 'on' | 'off' | ว่าง (ดูจากจำนวนพนักงาน) */
export const ewfOn = (setting, headcount, month) => ewfRate(month) > 0 && (setting === 'on' || (setting !== 'off' && headcount >= EWF_MIN_STAFF))
export const ewfPct = month => `${ewfRate(month) * 100}%`
