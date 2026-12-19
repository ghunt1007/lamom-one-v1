// (v1.0.2418) วันหยุดในระบบ (หน้าปฏิทินวันหยุด) โหลดครั้งเดียวต่อการเปิดแอป — ให้ปฏิทินเลือกวันที่ทุกช่องในแอป
// ทำเครื่องหมายวันหยุด และเตือนเมื่อเลือกวันหยุด (นัดลูกค้า/ส่งมอบ/ทดลองขับ ตรงวันที่ธนาคาร/โชว์รูมปิด)
let map = null, loading = null
export function holidayName(ymd) { return map ? map.get(String(ymd || '').slice(0, 10)) || '' : '' }
export function holidaysReady() { return !!map }
export function loadHolidays() {
  if (map) return Promise.resolve(map)
  if (!loading) {
    loading = import('../core/db.js')
      .then(({ listDocs }) => listDocs('holidays', [], 'date', 'asc', 500))
      .then(rows => { map = new Map((rows || []).filter(h => h && !h.deleted && h.date).map(h => [String(h.date).slice(0, 10), (h.name || 'วันหยุด') + (h.showroomOpen === false ? ' (โชว์รูมปิด)' : '')])) })
      .catch(() => { map = new Map() })
      .finally(() => { loading = null })
  }
  return loading
}
export function invalidateHolidays() { map = null }
