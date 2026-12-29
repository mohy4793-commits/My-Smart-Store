package com.mysmartstore.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.util.Log;

import androidx.core.app.NotificationCompat;

import java.io.File;

import waengine.Waengine;

public class WhatsAppForegroundService extends Service {
    private static final String TAG = "MySmartStoreEngine";
    private static final String CHANNEL_ID = "mysmartstore_wa_engine";
    private static final int NOTIF_ID = 4793;
    public static final int ENGINE_PORT = 18456;

    public static volatile boolean engineStarted = false;
    public static volatile String engineError = "";

    @Override
    public void onCreate() {
        super.onCreate();
        createNotificationChannel();
        startForegroundSafe();
        startEngineAsync();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        startForegroundSafe();
        startEngineAsync();
        return START_STICKY;
    }

    private void startForegroundSafe() {
        try {
            Intent openIntent = new Intent(this, MainActivity.class);
            openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            int piFlags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                piFlags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pendingIntent = PendingIntent.getActivity(this, 0, openIntent, piFlags);

            Notification notification = new NotificationCompat.Builder(this, CHANNEL_ID)
                    .setContentTitle("متجري الذكي")
                    .setContentText("محرك ربط واتساب يعمل في الخلفية")
                    .setSmallIcon(getApplicationInfo().icon)
                    .setOngoing(true)
                    .setSilent(true)
                    .setPriority(NotificationCompat.PRIORITY_LOW)
                    .setContentIntent(pendingIntent)
                    .build();

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            } else {
                startForeground(NOTIF_ID, notification);
            }
        } catch (Throwable t) {
            Log.w(TAG, "Foreground notification fallback: " + t.getMessage());
        }
    }

    private void startEngineAsync() {
        if (engineStarted) return;
        new Thread(() -> {
            synchronized (WhatsAppForegroundService.class) {
                if (engineStarted) return;
                try {
                    File dataDir = new File(getFilesDir(), "waengine");
                    if (!dataDir.exists()) dataDir.mkdirs();
                    String err = Waengine.startServer(dataDir.getAbsolutePath(), ENGINE_PORT);
                    if (err != null && !err.isEmpty()) {
                        engineError = err;
                        Log.e(TAG, "Engine start failed: " + err);
                    } else {
                        engineStarted = true;
                        engineError = "";
                        Log.i(TAG, "Native whatsmeow engine running on 127.0.0.1:" + ENGINE_PORT);
                    }
                } catch (Throwable t) {
                    engineError = t.getMessage() != null ? t.getMessage() : t.toString();
                    Log.e(TAG, "Engine exception", t);
                }
            }
        }, "waengine-starter").start();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "محرك ربط واتساب",
                    NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("يحافظ على استمرار اتصال واتساب أثناء العمل على التطبيق");
            channel.setShowBadge(false);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(channel);
            }
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
