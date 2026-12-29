package com.mysmartstore.app;

import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.os.Build;
import android.provider.Settings;
import android.text.TextUtils;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.List;

@CapacitorPlugin(name = "NativeWhatsApp")
public class NativeWhatsAppPlugin extends Plugin {
    private BroadcastReceiver notifReceiver;

    @Override
    public void load() {
        notifReceiver = new BroadcastReceiver() {
            @Override
            public void onReceive(Context context, Intent intent) {
                if (intent == null || !WhatsAppNotificationService.ACTION_WA_NOTIF_MSG.equals(intent.getAction())) {
                    return;
                }
                JSObject payload = new JSObject();
                payload.put("contact", intent.getStringExtra("contact"));
                payload.put("phone", intent.getStringExtra("phone"));
                payload.put("body", intent.getStringExtra("body"));
                payload.put("packageName", intent.getStringExtra("packageName"));
                payload.put("timestamp", intent.getLongExtra("timestamp", System.currentTimeMillis()));
                notifyListeners("whatsappNotificationMessage", payload);
            }
        };

        IntentFilter filter = new IntentFilter(WhatsAppNotificationService.ACTION_WA_NOTIF_MSG);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getContext().registerReceiver(notifReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            getContext().registerReceiver(notifReceiver, filter);
        }
    }

    @Override
    protected void handleOnDestroy() {
        if (notifReceiver != null) {
            try {
                getContext().unregisterReceiver(notifReceiver);
            } catch (Exception ignored) {
            }
            notifReceiver = null;
        }
    }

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

        // Wait briefly for the embedded Go HTTP server to bind
        long deadline = System.currentTimeMillis() + 3000;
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
    public void checkNotificationPermission(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("granted", isNotificationListenerEnabled());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(new JSObject().put("opened", true));
        } catch (Exception e) {
            call.reject("تعذر فتح إعدادات الإشعارات: " + e.getMessage());
        }
    }

    @PluginMethod
    public void replyViaNotification(PluginCall call) {
        String contact = call.getString("contact", "");
        String phone = call.getString("phone", "");
        String message = call.getString("message", "");
        boolean sent = WhatsAppNotificationService.sendDirectReply(getContext(), contact, message);
        if (!sent && phone != null && !phone.isEmpty()) {
            sent = WhatsAppNotificationService.sendDirectReply(getContext(), phone, message);
        }
        JSObject ret = new JSObject();
        ret.put("sent", sent);
        call.resolve(ret);
    }

    @PluginMethod
    public void getPendingNotificationMessages(PluginCall call) {
        List<WhatsAppNotificationService.CapturedMessage> msgs = WhatsAppNotificationService.drainPendingMessages();
        JSArray arr = new JSArray();
        for (WhatsAppNotificationService.CapturedMessage m : msgs) {
            JSObject obj = new JSObject();
            obj.put("contact", m.contact);
            obj.put("phone", m.phone);
            obj.put("body", m.body);
            obj.put("packageName", m.packageName);
            obj.put("timestamp", m.timestamp);
            arr.put(obj);
        }
        JSObject ret = new JSObject();
        ret.put("messages", arr);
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

    private boolean isNotificationListenerEnabled() {
        String pkgName = getContext().getPackageName();
        String flat = Settings.Secure.getString(getContext().getContentResolver(), "enabled_notification_listeners");
        if (TextUtils.isEmpty(flat)) return false;
        String[] names = flat.split(":");
        for (String name : names) {
            ComponentName cn = ComponentName.unflattenFromString(name);
            if (cn != null && TextUtils.equals(pkgName, cn.getPackageName())) {
                return true;
            }
        }
        return false;
    }
}
