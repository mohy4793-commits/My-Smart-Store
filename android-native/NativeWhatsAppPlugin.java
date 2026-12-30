package com.mysmartstore.app;

import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "NativeWhatsApp")
public class NativeWhatsAppPlugin extends Plugin {

    @PluginMethod
    public void ensureEngineRunning(PluginCall call) {
        try {
            Intent svc = new Intent(getContext(), WhatsAppForegroundService.class);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                getContext().startForegroundService(svc);
            } else {
                getContext().startService(svc);
            }
        } catch (Throwable ignored) {
        }

        long deadline = System.currentTimeMillis() + 4000;
        while (!WhatsAppForegroundService.engineStarted
                && WhatsAppForegroundService.engineError.isEmpty()
                && System.currentTimeMillis() < deadline) {
            try {
                Thread.sleep(120);
            } catch (InterruptedException ignored) {
                break;
            }
        }

        JSObject ret = new JSObject();
        ret.put("engineUrl", "http://127.0.0.1:" + WhatsAppForegroundService.ENGINE_PORT);
        ret.put("ready", WhatsAppForegroundService.engineStarted);
        ret.put("error", WhatsAppForegroundService.engineError);
        call.resolve(ret);
    }

    @PluginMethod
    public void openWhatsAppApp(PluginCall call) {
        PackageManager pm = getContext().getPackageManager();
        Intent launch = pm.getLaunchIntentForPackage("com.whatsapp.w4b");
        if (launch == null) {
            launch = pm.getLaunchIntentForPackage("com.whatsapp");
        }
        if (launch != null) {
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(launch);
            call.resolve(new JSObject().put("opened", true));
        } else {
            call.resolve(new JSObject().put("opened", false));
        }
    }
}
