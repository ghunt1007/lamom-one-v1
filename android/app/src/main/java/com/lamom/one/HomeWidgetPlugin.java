package com.lamom.one;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {
    @PluginMethod
    public void update(PluginCall call) {
        int leads = Math.max(0, call.getInt("leads", 0));
        int followups = Math.max(0, call.getInt("followups", 0));
        int deliveries = Math.max(0, call.getInt("deliveries", 0));
        int income = Math.max(0, call.getInt("income", 0));
        String dateLabel = call.getString("dateLabel", "วันนี้");

        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(
            LamomHomeWidgetProvider.PREFS, Context.MODE_PRIVATE
        );
        prefs.edit()
            .putInt("leads", leads)
            .putInt("followups", followups)
            .putInt("deliveries", deliveries)
            .putInt("income", income)
            .putString("dateLabel", dateLabel)
            .putString("updatedAt", String.valueOf(System.currentTimeMillis()))
            .apply();

        LamomHomeWidgetProvider.refresh(context);
        call.resolve();
    }
}
