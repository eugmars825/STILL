package app.still.sleep;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

public class SleepAudioService extends Service {

    public static final String EXTRA_TITLE = "track_title";
    public static final String ACTION_START = "app.still.sleep.action.START";
    public static final String ACTION_STOP = "app.still.sleep.action.STOP";
    public static final String ACTION_STOP_FROM_NOTIFICATION = "app.still.sleep.action.STOP_FROM_NOTIFICATION";
    public static final String ACTION_UPDATE_TITLE = "app.still.sleep.action.UPDATE_TITLE";
    private static final String CHANNEL_ID = "still_sleep_playback";
    private static final int NOTIFICATION_ID = 1001;
    private static final long MAX_WAKE_LOCK_MS = 10L * 60L * 60L * 1000L;

    private PowerManager.WakeLock wakeLock;
    private boolean inForeground = false;
    public static volatile boolean isRunning = false;

    @Override
    public void onCreate() {
        super.onCreate();
        ensureNotificationChannel();
    }

    private void promoteToForeground(String title) {
        Notification notification = buildNotification(title);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ServiceCompat.startForeground(
                    this,
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                );
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
            inForeground = true;
            isRunning = true;
        } catch (Exception ignored) {
            // Avoid crashing on strict OEM background foreground-service rules
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String title = "Calm Sleep Audio";
        if (intent != null && intent.hasExtra(EXTRA_TITLE)) {
            String candidate = intent.getStringExtra(EXTRA_TITLE);
            if (candidate != null && !candidate.trim().isEmpty()) {
                title = candidate.trim();
            }
        }

        // Always satisfy Android's startForeground() contract before stopping on ACTION_STOP
        // so rapid start->stop sequences never trigger ForegroundServiceDidNotStartInTimeException.
        if (!inForeground) {
            promoteToForeground(title);
        }

        String action = intent != null ? intent.getAction() : null;
        if (ACTION_STOP_FROM_NOTIFICATION.equals(action) || ACTION_STOP.equals(action)) {
            boolean fromNotif = ACTION_STOP_FROM_NOTIFICATION.equals(action);
            if (fromNotif) {
                NativeRadioPlayer.stop(true);
                NativeLayerPlayer.stopAll();
                StillNativeBridge.clearAudioServiceActive();
                MainActivity.notifyWebFromService("still-native-stop-requested", "{}");
            }
            releaseWakeLock();
            isRunning = false;
            try {
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
                inForeground = false;
            } catch (Exception ignored) {
                // Ignore stop foreground errors
            }
            stopSelf(startId);
            return START_NOT_STICKY;
        }

        if (ACTION_UPDATE_TITLE.equals(action)) {
            promoteToForeground(title);
            return START_NOT_STICKY;
        }

        acquireWakeLock();
        promoteToForeground(title);
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        NativeRadioPlayer.stop(false);
        NativeLayerPlayer.stopAll();
        releaseWakeLock();
        inForeground = false;
        isRunning = false;
        try {
            ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        } catch (Exception ignored) {
            // Ignore stop foreground errors
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager == null) return;
            NotificationChannel existing = manager.getNotificationChannel(CHANNEL_ID);
            if (existing != null) return;

            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "STILL Sleep Audio",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Keeps STILL sleep audio playing smoothly while your screen is locked.");
            channel.setSound(null, null);
            channel.enableVibration(false);
            channel.enableLights(false);
            channel.setShowBadge(false);
            manager.createNotificationChannel(channel);
        }
    }

    private Notification buildNotification(String trackTitle) {
        Intent launchIntent = new Intent(this, MainActivity.class);
        launchIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent contentIntent = PendingIntent.getActivity(this, 0, launchIntent, pendingFlags);

        Intent stopIntent = new Intent(this, SleepAudioService.class);
        stopIntent.setAction(ACTION_STOP_FROM_NOTIFICATION);
        PendingIntent stopPi = PendingIntent.getService(this, 1, stopIntent, pendingFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_still)
            .setContentTitle("STILL · Playing")
            .setContentText(trackTitle)
            .setOngoing(true)
            .setSilent(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setColor(0xFFD98A33)
            .setContentIntent(contentIntent)
            .addAction(0, "Stop", stopPi)
            .build();
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "STILL::SleepAudioWakeLock");
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(MAX_WAKE_LOCK_MS);
            }
        } catch (Exception ignored) {
            // Ignore wake lock acquisition issues
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
            // Ignore wake lock release issues
        }
    }
}
