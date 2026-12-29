package com.mysmartstore.app;

import android.app.Notification;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.RemoteInput;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentLinkedQueue;

/**
 * Native Android NotificationListenerService + RemoteInput bridge for WhatsApp & WhatsApp Business.
 * Enables instant 1-tap linking on the same phone with zero QR codes and zero external servers.
 */
public class WhatsAppNotificationService extends NotificationListenerService {
    private static final String TAG = "MySmartStoreNotif";
    public static final String ACTION_WA_NOTIF_MSG = "com.mysmartstore.app.WA_NOTIF_MSG";

    private static final String PKG_WHATSAPP = "com.whatsapp";
    private static final String PKG_WHATSAPP_BIZ = "com.whatsapp.w4b";
    private static final long MAX_AGE_MS = 2 * 60 * 1000L;

    public static class ReplyHandle {
        public final PendingIntent pendingIntent;
        public final RemoteInput[] remoteInputs;
        public final long updatedAt;

        public ReplyHandle(PendingIntent pi, RemoteInput[] ris) {
            this.pendingIntent = pi;
            this.remoteInputs = ris;
            this.updatedAt = System.currentTimeMillis();
        }
    }

    public static class CapturedMessage {
        public final String contact;
        public final String phone;
        public final String body;
        public final String packageName;
        public final long timestamp;

        public CapturedMessage(String contact, String phone, String body, String packageName, long timestamp) {
            this.contact = contact;
            this.phone = phone;
            this.body = body;
            this.packageName = packageName;
            this.timestamp = timestamp;
        }
    }

    private static final Map<String, ReplyHandle> replyHandles = new ConcurrentHashMap<>();
    private static final Map<String, String> lastMsgByContact = new ConcurrentHashMap<>();
    private static final Set<String> sentByApp = Collections.newSetFromMap(new ConcurrentHashMap<>());
    private static final ConcurrentLinkedQueue<CapturedMessage> pendingQueue = new ConcurrentLinkedQueue<>();

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null) return;
        String pkg = sbn.getPackageName();
        if (!PKG_WHATSAPP.equals(pkg) && !PKG_WHATSAPP_BIZ.equals(pkg)) return;

        Notification notif = sbn.getNotification();
        if (notif == null) return;

        // Ignore stale notifications re-posted by the system
        if (notif.when > 0 && (System.currentTimeMillis() - notif.when) > MAX_AGE_MS) return;

        Bundle extras = notif.extras;
        if (extras == null) return;

        // Skip group conversations
        if (extras.getBoolean("android.isGroupConversation", false)) return;
        if (extras.getCharSequence(Notification.EXTRA_CONVERSATION_TITLE) != null) return;

        CharSequence titleCs = extras.getCharSequence(Notification.EXTRA_TITLE);
        CharSequence textCs = extras.getCharSequence(Notification.EXTRA_TEXT);
        String title = titleCs != null ? titleCs.toString().trim() : "";
        String text = textCs != null ? textCs.toString().trim() : "";

        // Prefer the latest individual message from MessagingStyle EXTRA_MESSAGES when available
        // so multiple unread messages from the same customer still deliver the newest text.
        try {
            android.os.Parcelable[] msgParcelables = extras.getParcelableArray(Notification.EXTRA_MESSAGES);
            if (msgParcelables != null && msgParcelables.length > 0) {
                android.os.Parcelable last = msgParcelables[msgParcelables.length - 1];
                if (last instanceof Bundle) {
                    CharSequence latestText = ((Bundle) last).getCharSequence("text");
                    if (latestText != null && !latestText.toString().trim().isEmpty()) {
                        text = latestText.toString().trim();
                    }
                }
            }
        } catch (Exception ignored) {
        }

        if (title.isEmpty() || text.isEmpty()) return;
        if (title.equalsIgnoreCase("WhatsApp") || title.equalsIgnoreCase("WhatsApp Business")
                || title.contains("واتساب")) return;

        // Skip summary notifications ("3 messages from 2 chats" / "رسائل من")
        String lowerText = text.toLowerCase();
        if ((lowerText.contains("messages") && lowerText.contains("chat"))
                || (text.contains("رسائل") && text.contains("دردش"))
                || lowerText.contains("checking for new messages")
                || text.contains("جاري التحقق من وجود رسائل")) {
            return;
        }

        // Skip own replies echoed back in notification shade
        if (title.equalsIgnoreCase("You") || title.equals("أنت")
                || text.startsWith("You: ") || text.startsWith("أنت: ")) {
            return;
        }
        if (sentByApp.remove(text)) {
            return;
        }

        // Extract Reply action (standard actions first, then WearableExtender — Watomatic pattern)
        ReplyHandle handle = extractReplyHandle(notif);
        if (handle == null) return;

        // Deduplicate exact repeated re-posts
        String prev = lastMsgByContact.get(title);
        if (text.equals(prev)) return;
        lastMsgByContact.put(title, text);

        // Save reply handle under both display title and digits-only phone (if title looks like phone)
        replyHandles.put(title.toLowerCase(), handle);
        String digits = title.replaceAll("\\D+", "");
        if (digits.length() >= 8) {
            replyHandles.put(digits, handle);
        }

        CapturedMessage msg = new CapturedMessage(
                title,
                digits.length() >= 8 ? digits : "",
                text,
                pkg,
                sbn.getPostTime()
        );

        pendingQueue.add(msg);
        while (pendingQueue.size() > 100) {
            pendingQueue.poll();
        }

        Intent bi = new Intent(ACTION_WA_NOTIF_MSG);
        bi.putExtra("contact", msg.contact);
        bi.putExtra("phone", msg.phone);
        bi.putExtra("body", msg.body);
        bi.putExtra("packageName", msg.packageName);
        bi.putExtra("timestamp", msg.timestamp);
        bi.setPackage(getPackageName());
        sendBroadcast(bi);
    }

    private ReplyHandle extractReplyHandle(Notification notif) {
        List<NotificationCompat.Action> candidates = new ArrayList<>();
        int count = NotificationCompat.getActionCount(notif);
        for (int i = 0; i < count; i++) {
            NotificationCompat.Action act = NotificationCompat.getAction(notif, i);
            if (act != null) candidates.add(act);
        }
        NotificationCompat.WearableExtender wearable = new NotificationCompat.WearableExtender(notif);
        candidates.addAll(wearable.getActions());

        NotificationCompat.Action fallbackAction = null;
        for (NotificationCompat.Action act : candidates) {
            RemoteInput[] ris = act.getRemoteInputs();
            if (ris == null || ris.length == 0 || act.getActionIntent() == null) continue;
            boolean allowsFreeForm = false;
            for (RemoteInput ri : ris) {
                if (ri != null && ri.getAllowFreeFormInput()) {
                    allowsFreeForm = true;
                    break;
                }
            }
            if (!allowsFreeForm) continue;

            CharSequence actionTitle = act.getTitle();
            if (actionTitle != null) {
                String t = actionTitle.toString().toLowerCase();
                if (t.contains("reply") || t.contains("رد")) {
                    return new ReplyHandle(act.getActionIntent(), ris);
                }
            }
            if (fallbackAction == null) fallbackAction = act;
        }
        if (fallbackAction != null) {
            return new ReplyHandle(fallbackAction.getActionIntent(), fallbackAction.getRemoteInputs());
        }
        return null;
    }

    public static boolean sendDirectReply(Context ctx, String contactOrPhone, String replyText) {
        if (contactOrPhone == null || replyText == null || replyText.trim().isEmpty()) return false;
        String key = contactOrPhone.trim().toLowerCase();
        ReplyHandle handle = replyHandles.get(key);
        if (handle == null) {
            String digits = contactOrPhone.replaceAll("\\D+", "");
            if (digits.length() >= 8) {
                handle = replyHandles.get(digits);
            }
        }
        if (handle == null || handle.pendingIntent == null || handle.remoteInputs == null) {
            return false;
        }

        try {
            Intent intent = new Intent();
            Bundle results = new Bundle();
            for (RemoteInput ri : handle.remoteInputs) {
                if (ri != null && ri.getResultKey() != null) {
                    results.putCharSequence(ri.getResultKey(), replyText);
                }
            }
            RemoteInput.addResultsToIntent(handle.remoteInputs, intent, results);
            sentByApp.add(replyText);
            handle.pendingIntent.send(ctx, 0, intent);
            Log.i(TAG, "Sent silent RemoteInput reply to: " + contactOrPhone);
            return true;
        } catch (Exception e) {
            Log.e(TAG, "RemoteInput reply failed: " + e.getMessage());
            return false;
        }
    }

    public static List<CapturedMessage> drainPendingMessages() {
        List<CapturedMessage> out = new ArrayList<>();
        CapturedMessage item;
        while ((item = pendingQueue.poll()) != null) {
            out.add(item);
        }
        return out;
    }
}
