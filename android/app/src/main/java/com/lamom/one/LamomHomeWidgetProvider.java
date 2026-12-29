package com.lamom.one;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

public class LamomHomeWidgetProvider extends AppWidgetProvider {
    public static final String PREFS = "lamom_home_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) updateOne(context, manager, id);
    }

    public static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        ComponentName component = new ComponentName(context, LamomHomeWidgetProvider.class);
        int[] ids = manager.getAppWidgetIds(component);
        for (int id : ids) updateOne(context, manager, id);
    }

    private static void updateOne(Context context, AppWidgetManager manager, int id) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_executive);
        views.setTextViewText(R.id.widget_date, prefs.getString("dateLabel", "เปิดแอปเพื่ออัปเดต"));
        views.setTextViewText(R.id.widget_leads, String.valueOf(prefs.getInt("leads", 0)));
        views.setTextViewText(R.id.widget_followups, String.valueOf(prefs.getInt("followups", 0)));
        views.setTextViewText(R.id.widget_deliveries, String.valueOf(prefs.getInt("deliveries", 0)));
        views.setTextViewText(R.id.widget_income, String.valueOf(prefs.getInt("income", 0)));

        Intent open = new Intent(context, MainActivity.class);
        open.putExtra(MainActivity.EXTRA_WIDGET_ROUTE, "/crm/my-day");
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pending = PendingIntent.getActivity(
            context, 4101, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        views.setOnClickPendingIntent(R.id.widget_root, pending);
        manager.updateAppWidget(id, views);
    }
}
