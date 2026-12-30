package com.lamom.one;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {
    private int count(PluginCall call, String key) { return Math.max(0, Math.min(999, call.getInt(key, 0))); }
    private String shortText(PluginCall call, String key, String fallback, int max) {
        String value = call.getString(key, fallback);
        if (value == null) value = fallback;
        value = value.replace("\\n", " ").replace("\\r", " ").trim();
        return value.length() > max ? value.substring(0, max) : value;
    }
    @PluginMethod
    public void update(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(LamomHomeWidgetProvider.PREFS, Context.MODE_PRIVATE);
        prefs.edit()
            .putInt("today", count(call, "today"))
            .putInt("deliveries", count(call, "deliveries"))
            .putInt("documents", count(call, "documents"))
            .putInt("finance", count(call, "finance"))
            .putInt("insurance", count(call, "insurance"))
            .putInt("custom", count(call, "custom"))
            .putInt("other", count(call, "other"))
            .putString("next1", shortText(call, "next1", "ยังไม่มีงานถัดไป", 52))
            .putString("next2", shortText(call, "next2", "", 52))
            .putString("holiday", shortText(call, "holiday", "", 64))
            .putString("dateLabel", shortText(call, "dateLabel", "วันนี้", 32))
            .putString("updatedAt", String.valueOf(System.currentTimeMillis())).apply();
        LamomHomeWidgetProvider.refresh(context);
        call.resolve();
    }
}
