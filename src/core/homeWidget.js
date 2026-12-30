import { Capacitor, registerPlugin } from '@capacitor/core'

// Native Android executive widget. Browser/PWA builds intentionally no-op.
const HomeWidget = registerPlugin('HomeWidget')
const count = v => Math.max(0, Math.min(999, Number(v) || 0))
const short = (v, n = 52) => String(v || '').replace(/[\\r\\n]+/g, ' ').trim().slice(0, n)

export function syncHomeWidget(summary = {}) {
  if (!Capacitor.isNativePlatform()) return
  try {
    HomeWidget.update({
      today: count(summary.today), deliveries: count(summary.deliveries),
      documents: count(summary.documents), finance: count(summary.finance),
      insurance: count(summary.insurance), custom: count(summary.custom),
      other: count(summary.other), next1: short(summary.next1), next2: short(summary.next2),
      holiday: short(summary.holiday, 64), dateLabel: short(summary.dateLabel, 32) || 'วันนี้',
    }).catch(() => {})
  } catch { /* Never interrupt the calendar page if the native bridge is unavailable. */ }
}
