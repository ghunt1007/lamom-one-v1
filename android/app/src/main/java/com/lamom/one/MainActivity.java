package com.lamom.one;

import android.content.Intent;
import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static final String EXTRA_WIDGET_ROUTE = "com.lamom.one.WIDGET_ROUTE";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(HomeWidgetPlugin.class);
        super.onCreate(savedInstanceState);
        openWidgetRoute(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openWidgetRoute(intent);
    }

    private void openWidgetRoute(Intent intent) {
        if (intent == null) return;
        String route = intent.getStringExtra(EXTRA_WIDGET_ROUTE);
        if (route == null || !route.startsWith("/")) return;
        if (getBridge() != null && getBridge().getWebView() != null) {
            String safeRoute = route.replace("\\", "").replace("'", "");
            getBridge().getWebView().postDelayed(() ->
                getBridge().getWebView().evaluateJavascript(
                    "window.location.assign('" + safeRoute + "')", null
                ), 900
            );
        }
        intent.removeExtra(EXTRA_WIDGET_ROUTE);
    }
}
