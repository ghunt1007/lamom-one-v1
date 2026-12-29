import { Capacitor, registerPlugin } from '@capacitor/core'

// Native Android home-screen widget. On the PWA/browser build this is intentionally a no-op.
const HomeWidget = registerPlugin('HomeWidget')

export function syncHomeWidget(summary = {}) {
  if (!Capacitor.isNativePlatform()) return
  try {
    HomeWidget.update({
      leads: Math.max(0, Number(summary.leads) || 0),
      followups: Math.max(0, Number(summary.followups) || 0),
      deliveries: Math.max(0, Number(summary.deliveries) || 0),
      income: Math.max(0, Number(summary.income) || 0),
      dateLabel: String(summary.dateLabel || 'วันนี้').slice(0, 32),
    }).catch(() => {})
  } catch {
    // The widget must never interrupt the CRM page if the native bridge is unavailable.
  }
}
