package app.still.sleep;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.KeyEvent;
import androidx.annotation.Nullable;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

/**
 * "Sleep timer for other apps": counts down while YouTube / Spotify (or any media app)
 * plays in the foreground or background, then fades media volume, pauses playback the
 * standard way (audio-focus request + media pause key), and restores the volume.
 * Runs natively because the WebView's JS timers are suspended while STILL is in background.
 */
public class ExternalSleepTimerService extends Service {

    public static final String ACTION_START = "app.still.sleep.action.EXT_TIMER_START";
    public static final String ACTION_CANCEL = "app.still.sleep.action.EXT_TIMER_CANCEL";
    public static final String EXTRA_MINUTES = "minutes";
    public static final String EXTRA_FADE_SEC = "fade_sec";
    public static final String EXTRA_LABEL = "label";

    private static final String CHANNEL_ID = "still_external_timer";
    private static final int NOTIFICATION_ID = 1002;

    /** elapsedRealtime when the timer ends; 0 when no timer is running. Read by the JS bridge. */
    static volatile long endsAtElapsed = 0L;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private PowerManager.WakeLock wakeLock;
    private String label = "your media app";
    private int fadeSec = 30;
    private boolean fading = false;
    private int pendingRestoreVol = -1;

    public static long remainingSec() {
        long end = endsAtElapsed;
        if (end <= 0L) return -1L;
        return Math.max(0L, (end - SystemClock.elapsedRealtime()) / 1000L);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // Satisfy the startForeground() contract first, whatever the action.
        promote(buildNotification(0L));
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_CANCEL.equals(action) || intent == null) {
            if (fading && pendingRestoreVol >= 0) {
                AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
                if (am != null) {
                    try {
                        am.setStreamVolume(AudioManager.STREAM_MUSIC, pendingRestoreVol, 0);
                    } catch (Exception ignored) { }
                }
            }
            finish();
            return START_NOT_STICKY;
        }
        int minutes = Math.max(1, Math.min(600, intent.getIntExtra(EXTRA_MINUTES, 30)));
        fadeSec = Math.max(0, Math.min(120, intent.getIntExtra(EXTRA_FADE_SEC, 30)));
        String l = intent.getStringExtra(EXTRA_LABEL);
        if (l != null && !l.trim().isEmpty()) label = l.trim();

        handler.removeCallbacksAndMessages(null);
        fading = false;
        endsAtElapsed = SystemClock.elapsedRealtime() + minutes * 60_000L;
        acquireWakeLock(minutes * 60_000L + (fadeSec + 120) * 1000L);
        tick();
        return START_NOT_STICKY;
    }

    private void tick() {
        long left = remainingSec();
        if (left < 0) return;
        if (left <= fadeSec) {
            startFadeAndPause();
            return;
        }
        updateNotification(left);
        long next = Math.min(30_000L, (left - fadeSec) * 1000L);
        handler.postDelayed(this::tick, Math.max(1000L, next));
    }

    private void startFadeAndPause() {
        if (fading) return;
        fading = true;
        // STILL's own rain/brown/hearth layers fade over the same seconds.
        MainActivity.notifyWebFromService("still-external-timer-fade", "{\"fadeSec\":" + fadeSec + "}");
        // Native layers fade here directly: the web app may be frozen while the screen is off.
        NativeLayerPlayer.fadeOut(fadeSec);
        final AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am == null) { pauseOtherApps(null, -1); return; }
        final int startVol = am.getStreamVolume(AudioManager.STREAM_MUSIC);
        pendingRestoreVol = startVol;
        updateNotification(0L);
        if (fadeSec == 0) {
            pauseOtherApps(am, startVol);
            return;
        }
        final int steps = fadeSec;
        for (int i = 1; i <= steps; i++) {
            final int step = i;
            handler.postDelayed(() -> {
                int v = Math.round(startVol * (1f - (float) step / steps));
                try { am.setStreamVolume(AudioManager.STREAM_MUSIC, Math.max(0, v), 0); } catch (Exception ignored) { }
                if (step == steps) pauseOtherApps(am, startVol);
            }, step * 1000L);
        }
    }

    private void pauseOtherApps(@Nullable AudioManager am, int restoreVol) {
        AudioFocusRequest req = null;
        // Silence STILL's layers and end its background keep-alive before the volume is restored.
        MainActivity.notifyWebFromService("still-external-timer-ended", "{}");
        NativeLayerPlayer.stopAll();
        try {
            startService(new Intent(this, SleepAudioService.class).setAction(SleepAudioService.ACTION_STOP));
        } catch (Exception ignored) { }
        if (am != null) {
            try {
                // Standard pause: media apps pause themselves on permanent audio-focus loss.
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    req = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                        .setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build())
                        .build();
                    am.requestAudioFocus(req);
                } else {
                    am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
                }
            } catch (Exception ignored) { }
            try {
                // Backup: media pause key to the active media session.
                am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_MEDIA_PAUSE));
                am.dispatchMediaKeyEvent(new KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_MEDIA_PAUSE));
            } catch (Exception ignored) { }
        }
        final AudioFocusRequest heldReq = req;
        handler.postDelayed(() -> {
            if (am != null) {
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && heldReq != null) am.abandonAudioFocusRequest(heldReq);
                    else am.abandonAudioFocus(null);
                } catch (Exception ignored) { }
                // Restore the volume the user had, so the phone isn't left silent tomorrow.
                if (restoreVol >= 0) {
                    try { am.setStreamVolume(AudioManager.STREAM_MUSIC, restoreVol, 0); } catch (Exception ignored) { }
                }
            }
            finish();
        }, 2500L);
    }

    private void finish() {
        handler.removeCallbacksAndMessages(null);
        endsAtElapsed = 0L;
        fading = false;
        pendingRestoreVol = -1;
        releaseWakeLock();
        try { ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE); } catch (Exception ignored) { }
        stopSelf();
    }

    private void promote(Notification n) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ServiceCompat.startForeground(this, NOTIFICATION_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, n);
            }
        } catch (Exception ignored) { }
    }

    private void updateNotification(long leftSec) {
        try {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.notify(NOTIFICATION_ID, buildNotification(leftSec));
        } catch (Exception ignored) { }
    }

    private Notification buildNotification(long leftSec) {
        ensureChannel();
        String text = leftSec > 0
            ? "Pauses " + label + " in " + (leftSec / 60 + (leftSec % 60 > 0 ? 1 : 0)) + " min"
            : "Fading out " + label + "…";
        Intent cancel = new Intent(this, ExternalSleepTimerService.class).setAction(ACTION_CANCEL);
        PendingIntent cancelPi = PendingIntent.getService(this, 2, cancel,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 3, open,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_still)
            .setContentTitle("STILL sleep timer")
            .setContentText(text)
            .setContentIntent(openPi)
            .addAction(0, "Cancel", cancelPi)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .build();
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager m = getSystemService(NotificationManager.class);
            if (m == null || m.getNotificationChannel(CHANNEL_ID) != null) return;
            NotificationChannel c = new NotificationChannel(CHANNEL_ID, "STILL sleep timer (other apps)",
                NotificationManager.IMPORTANCE_LOW);
            c.setSound(null, null);
            c.enableVibration(false);
            m.createNotificationChannel(c);
        }
    }

    private void acquireWakeLock(long ms) {
        releaseWakeLock();
        try {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "STILL:ExternalSleepTimer");
                wakeLock.setReferenceCounted(false);
                wakeLock.acquire(ms);
            }
        } catch (Exception ignored) { }
    }

    private void releaseWakeLock() {
        try { if (wakeLock != null && wakeLock.isHeld()) wakeLock.release(); } catch (Exception ignored) { }
        wakeLock = null;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        releaseWakeLock();
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) { return null; }
}
