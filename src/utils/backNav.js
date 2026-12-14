// (v1.0.2367) มือถือ: ปุ่ม ‹ ย้อนกลับบนแถบบน (components/layout/Topbar.js)
export const DOCK_ROOTS = ['/', '/crm/my-day', '/crm/customers', '/crm/command', '/crm/bookings']
export function showBackFor(route, hops) {
  return hops > 0 && !!route && !DOCK_ROOTS.includes(String(route).split('?')[0])
}
