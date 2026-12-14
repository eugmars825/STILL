package app.still.sleep;

import android.Manifest;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.ContentObserver;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.AudioPlaybackConfiguration;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import android.view.KeyEvent;
import android.webkit.CookieManager;
import android.webkit.URLUtil;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Toast;
import androidx.activity.EdgeToEdge;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.lang.reflect.Method;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final String VOLUME_CHANGED_ACTION = "android.media.VOLUME_CHANGED_ACTION";
    private static final String STREAM_DEVICES_CHANGED_ACTION = "android.media.STREAM_DEVICES_CHANGED_ACTION";
    private static final String STREAM_MUTE_CHANGED_ACTION = "android.media.STREAM_MUTE_CHANGED_ACTION";
    private static final String EXTRA_VOLUME_STREAM_TYPE = "android.media.EXTRA_VOLUME_STREAM_TYPE";
    private static final String EXTRA_VOLUME_STREAM_VALUE = "android.media.EXTRA_VOLUME_STREAM_VALUE";
    private static final int REQ_POST_NOTIFICATIONS = 1001;
    private static final String PREFS_NAME = "still_native_prefs";
    private static final String KEY_NOTIF_PERMISSION_ASKED = "post_notifications_asked_v1";

    private ContentObserver volumeObserver;
    private BroadcastReceiver volumeReceiver;
    private boolean volumeObserverRegistered = false;
    private boolean volumeReceiverRegistered = false;

    private volatile int lastJsWriteMilli = -1;
    private volatile long lastJsWriteMs = 0L;
    private volatile int lastDispatchedMilli = -1;
    private volatile boolean fineVolumeSupported = true;
    private Method semGetFineVolume2Arg;
    private Method semGetFineVolume1Arg;
    private Method semSetFineVolume3Arg;

    // Lets ExternalSleepTimerService tell the web layer when the other-app timer fades / ends,
    // so STILL's own layers fade with it instead of coming back after the volume is restored.
    private static volatile MainActivity liveInstance;

    public static void notifyWebFromService(String eventName, String jsonDetail) {
        MainActivity a = liveInstance;
        if (a != null) a.dispatchJsEvent(eventName, jsonDetail);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        liveInstance = this;
        EdgeToEdge.enable(this);
        setVolumeControlStream(AudioManager.STREAM_MUSIC);
        configureStillWebView();
        registerSystemVolumeListeners();
        requestNotificationPermissionIfNeeded();
    }

    private void requestNotificationPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return;
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED) {
            return;
        }
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (prefs.getBoolean(KEY_NOTIF_PERMISSION_ASKED, false)) {
            return;
        }
        prefs.edit().putBoolean(KEY_NOTIF_PERMISSION_ASKED, true).apply();
        ActivityCompat.requestPermissions(
            this,
            new String[] { Manifest.permission.POST_NOTIFICATIONS },
            REQ_POST_NOTIFICATIONS
        );
    }

    private int tryReadSamsungFineVolume(AudioManager am) {
        if (!fineVolumeSupported || am == null) return -1;
        try {
            if (semGetFineVolume2Arg == null && semGetFineVolume1Arg == null) {
                try {
                    semGetFineVolume2Arg = AudioManager.class.getMethod(
                        "semGetFineVolume",
                        int.class,
                        int.class
                    );
                } catch (NoSuchMethodException ignored) {
                    try {
                        semGetFineVolume2Arg = AudioManager.class.getMethod(
                            "getFineVolume",
                            int.class,
                            int.class
                        );
                    } catch (NoSuchMethodException ignored2) {
                        try {
                            semGetFineVolume1Arg = AudioManager.class.getMethod(
                                "semGetFineVolume",
                                int.class
                            );
                        } catch (NoSuchMethodException ignored3) {
                            fineVolumeSupported = false;
                            return -1;
                        }
                    }
                }
            }
            Object raw = semGetFineVolume2Arg != null
                ? semGetFineVolume2Arg.invoke(am, AudioManager.STREAM_MUSIC, 0)
                : semGetFineVolume1Arg != null
                    ? semGetFineVolume1Arg.invoke(am, AudioManager.STREAM_MUSIC)
                    : null;
            if (raw instanceof Integer) {
                return (Integer) raw;
            }
        } catch (SecurityException ex) {
            fineVolumeSupported = false;
        } catch (Throwable ignored) {
            // Fall back safely to public AudioManager stream volume
        }
        return -1;
    }

    private boolean tryWriteSamsungFineVolume(AudioManager am, int fineIndex) {
        if (!fineVolumeSupported || am == null) return false;
        try {
            if (semSetFineVolume3Arg == null) {
                try {
                    semSetFineVolume3Arg = AudioManager.class.getMethod(
                        "semSetFineVolume",
                        int.class,
                        int.class,
                        int.class
                    );
                } catch (NoSuchMethodException ignored) {
                    return false;
                }
            }
            semSetFineVolume3Arg.invoke(am, AudioManager.STREAM_MUSIC, fineIndex, 0);
            return true;
        } catch (Throwable ignored) {
            return false;
        }
    }

    /** Returns { effectiveCurrent, effectiveMin, effectiveMax, isFineScale }. */
    private int[] readMediaVolumeSnapshot(int intentStreamValueHint) {
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        if (am == null) return null;
        int current = am.getStreamVolume(AudioManager.STREAM_MUSIC);
        int max = am.getStreamMaxVolume(AudioManager.STREAM_MUSIC);
        int min = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
            ? am.getStreamMinVolume(AudioManager.STREAM_MUSIC)
            : 0;
        if (max <= min) return null;

        boolean muted = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && am.isStreamMute(AudioManager.STREAM_MUSIC);
        if (muted) {
            current = min;
        }

        // Standard One UI / SoundAssistant 150-step scale when AudioManager exposes max == 15
        if (max == 15) {
            int fine = tryReadSamsungFineVolume(am);
            int fineMin = min * 10;
            int fineMax = max * 10;
            if (fine >= fineMin && fine <= fineMax && Math.abs(fine - current * 10) <= 10) {
                if (muted) {
                    fine = fineMin;
                }
                return new int[] { fine, fineMin, fineMax, 1 };
            }
        }

        // During VOLUME_CHANGED_ACTION, AudioManager.getStreamVolume() can momentarily lag behind
        // EXTRA_VOLUME_STREAM_VALUE by one step; prefer the valid hint when it differs.
        if (!muted && intentStreamValueHint >= min && intentStreamValueHint <= max && intentStreamValueHint != current) {
            current = intentStreamValueHint;
        }

        return new int[] { current, min, max, 0 };
    }

    public boolean isExternalMediaActive() {
        try {
            AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return true;
            int ownLayers = NativeLayerPlayer.getActiveTrackCount();
            boolean ownRadio = NativeRadioPlayer.isActive();
            if (ownLayers == 0 && !ownRadio) {
                return am.isMusicActive();
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                List<AudioPlaybackConfiguration> configs = am.getActivePlaybackConfigurations();
                int mediaCount = 0;
                if (configs != null) {
                    for (AudioPlaybackConfiguration cfg : configs) {
                        if (cfg == null) continue;
                        AudioAttributes attrs = cfg.getAudioAttributes();
                        if (attrs != null && attrs.getUsage() == AudioAttributes.USAGE_MEDIA) {
                            mediaCount++;
                        }
                    }
                }
                return mediaCount > (ownLayers + (ownRadio ? 1 : 0));
            }
            return true;
        } catch (Exception ignored) {
            return true;
        }
    }

    public double getSystemMediaVolumeNormalized() {
        int[] info = readMediaVolumeSnapshot(-1);
        if (info == null) return -1.0;
        double normalized = (double) (info[0] - info[1]) / (double) (info[2] - info[1]);
        return Math.max(0.0, Math.min(1.0, normalized));
    }

    public boolean setSystemMediaVolume(double normalized) {
        AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        int[] info = readMediaVolumeSnapshot(-1);
        if (am == null || info == null) return false;

        double clamped = Double.isFinite(normalized) ? Math.max(0.0, Math.min(1.0, normalized)) : 0.68;
        int min = info[1];
        int max = info[2];
        int current = info[0];
        boolean isFine = info[3] == 1;
        int targetIndex = min + (int) Math.round(clamped * (max - min));
        targetIndex = Math.max(min, Math.min(max, targetIndex));

        int normalizedMilli = (int) Math.round(((double) (targetIndex - min) / (double) (max - min)) * 1000.0);
        lastJsWriteMilli = normalizedMilli;
        lastJsWriteMs = SystemClock.elapsedRealtime();
        lastDispatchedMilli = normalizedMilli;

        if (targetIndex == current) {
            return true;
        }
        try {
            if (isFine && tryWriteSamsungFineVolume(am, targetIndex)) {
                return true;
            }
            int coarseTarget = isFine ? Math.round((float) targetIndex / 10.0f) : targetIndex;
            am.setStreamVolume(AudioManager.STREAM_MUSIC, coarseTarget, 0);
            return true;
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private void emitCurrentSystemVolume(boolean force, int intentStreamValueHint) {
        int[] info = readMediaVolumeSnapshot(intentStreamValueHint);
        if (info == null) return;
        int current = info[0];
        int min = info[1];
        int max = info[2];

        double normalized = Math.max(0.0, Math.min(1.0, (double) (current - min) / (double) (max - min)));
        int normalizedMilli = (int) Math.round(normalized * 1000.0);

        long now = SystemClock.elapsedRealtime();
        if (
            !force &&
            lastJsWriteMilli >= 0 &&
            Math.abs(normalizedMilli - lastJsWriteMilli) <= 8 &&
            (now - lastJsWriteMs) < 180L
        ) {
            return;
        }
        if (!force && normalizedMilli == lastDispatchedMilli) {
            return;
        }
        lastDispatchedMilli = normalizedMilli;

        try {
            JSONObject payload = new JSONObject();
            payload.put("volume", normalized);
            payload.put("index", current);
            payload.put("min", min);
            payload.put("max", max);
            payload.put("fine", info[3] == 1);
            dispatchJsEvent("still-native-volume-change", payload.toString());
        } catch (Exception ignored) {
            // Ignore telemetry JSON failure
        }
    }

    // Read immediately on every VOLUME_CHANGED / key event and perform quick + settled re-reads
    // so neither One UI fine steps nor HyperOS animating sliders miss the final step.
    private final Handler volumeSettleHandler = new Handler(Looper.getMainLooper());
    private final Runnable volumeSettleQuickRead = () -> emitCurrentSystemVolume(false, -1);
    private final Runnable volumeSettleFinalRead = () -> emitCurrentSystemVolume(true, -1);

    private void scheduleVolumeSettleReads(boolean immediateForce, int intentStreamValueHint) {
        emitCurrentSystemVolume(immediateForce, intentStreamValueHint);
        volumeSettleHandler.removeCallbacks(volumeSettleQuickRead);
        volumeSettleHandler.removeCallbacks(volumeSettleFinalRead);
        volumeSettleHandler.postDelayed(volumeSettleQuickRead, 80L);
        volumeSettleHandler.postDelayed(volumeSettleQuickRead, 220L);
        volumeSettleHandler.postDelayed(volumeSettleFinalRead, 450L);
    }

    private void registerSystemVolumeListeners() {
        try {
            volumeObserver = new ContentObserver(new Handler(Looper.getMainLooper())) {
                @Override
                public void onChange(boolean selfChange) {
                    scheduleVolumeSettleReads(false, -1);
                }
            };
            getContentResolver().registerContentObserver(Settings.System.CONTENT_URI, true, volumeObserver);
            volumeObserverRegistered = true;
        } catch (Exception ignored) {
            volumeObserverRegistered = false;
        }

        try {
            volumeReceiver = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (intent == null) return;
                    String action = intent.getAction();
                    if (VOLUME_CHANGED_ACTION.equals(action)) {
                        int streamType = intent.getIntExtra(EXTRA_VOLUME_STREAM_TYPE, -1);
                        if (streamType != -1 && streamType != AudioManager.STREAM_MUSIC) {
                            return;
                        }
                        int streamValue = intent.getIntExtra(EXTRA_VOLUME_STREAM_VALUE, -1);
                        scheduleVolumeSettleReads(false, streamValue);
                    } else if (
                        STREAM_DEVICES_CHANGED_ACTION.equals(action) ||
                        STREAM_MUTE_CHANGED_ACTION.equals(action)
                    ) {
                        scheduleVolumeSettleReads(true, -1);
                    }
                }
            };
            IntentFilter filter = new IntentFilter(VOLUME_CHANGED_ACTION);
            filter.addAction(STREAM_DEVICES_CHANGED_ACTION);
            filter.addAction(STREAM_MUTE_CHANGED_ACTION);
            ContextCompat.registerReceiver(this, volumeReceiver, filter, ContextCompat.RECEIVER_EXPORTED);
            volumeReceiverRegistered = true;
        } catch (Exception ignored) {
            volumeReceiverRegistered = false;
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        boolean handled = super.dispatchKeyEvent(event);
        if (event != null) {
            int keyCode = event.getKeyCode();
            if (
                keyCode == KeyEvent.KEYCODE_VOLUME_UP ||
                keyCode == KeyEvent.KEYCODE_VOLUME_DOWN ||
                keyCode == KeyEvent.KEYCODE_VOLUME_MUTE
            ) {
                int action = event.getAction();
                if (action == KeyEvent.ACTION_DOWN) {
                    scheduleVolumeSettleReads(false, -1);
                } else if (action == KeyEvent.ACTION_UP) {
                    scheduleVolumeSettleReads(true, -1);
                }
            }
        }
        return handled;
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            emitCurrentSystemVolume(true, -1);
        }
    }


    public void dispatchJsEvent(final String eventName, final String jsonDetail) {
        runOnUiThread(() -> {
            if (getBridge() == null || getBridge().getWebView() == null) {
                return;
            }
            String safeJson = (jsonDetail == null || jsonDetail.trim().isEmpty())
                ? "null"
                : jsonDetail.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
            String js =
                "window.dispatchEvent(new CustomEvent(" +
                JSONObject.quote(eventName) +
                ", { detail: " +
                safeJson +
                " }));";
            getBridge().getWebView().evaluateJavascript(js, null);
        });
    }

    // Samsung One UI (Android 17): VOLUME_CHANGED broadcasts never reach the app, and
    // Settings.System only updates on whole 15-step changes, while the phone's panel moves in
    // 150 fine steps. While STILL is on screen, read semGetFineVolume every 250 ms (cheap) and
    // send it to the slider only when it changes. Stops in onPause.
    private static final long VOLUME_POLL_MS = 250L;
    private boolean volumePollActive = false;
    private final Runnable volumePollTick = new Runnable() {
        @Override
        public void run() {
            if (!volumePollActive) return;
            emitCurrentSystemVolume(false, -1);
            volumeSettleHandler.postDelayed(this, VOLUME_POLL_MS);
        }
    };

    @Override
    public void onResume() {
        super.onResume();
        emitCurrentSystemVolume(true, -1);
        volumePollActive = true;
        volumeSettleHandler.removeCallbacks(volumePollTick);
        volumeSettleHandler.postDelayed(volumePollTick, VOLUME_POLL_MS);
    }

    @Override
    public void onPause() {
        volumePollActive = false;
        volumeSettleHandler.removeCallbacks(volumePollTick);
        super.onPause();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        if (intent != null) {
            String data = intent.getDataString();
            if (data != null && data.startsWith("still-sleep://spotify-callback")) {
                try {
                    JSONObject payload = new JSONObject();
                    payload.put("url", data);
                    dispatchJsEvent("still-native-deep-link", payload.toString());
                } catch (Exception ignored) {
                    // Ignore malformed deep link payload
                }
            }
        }
    }

    private void configureStillWebView() {
        if (getBridge() == null || getBridge().getWebView() == null) {
            return;
        }

        WebView webView = getBridge().getWebView();
        WebSettings settings = webView.getSettings();
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        webView.addJavascriptInterface(new StillNativeBridge(this), "StillAndroid");

        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (url == null || url.trim().isEmpty()) {
                return;
            }

            String guessedName = URLUtil.guessFileName(url, contentDisposition, mimeType);
            String safeMime = (mimeType != null && !mimeType.trim().isEmpty())
                ? mimeType.trim()
                : "application/octet-stream";

            boolean isLocalOrBlob =
                url.startsWith("blob:") ||
                url.startsWith("data:") ||
                url.startsWith("https://localhost") ||
                url.startsWith("http://localhost");

            if (isLocalOrBlob) {
                String js =
                    "(function(){" +
                    "var u=" + JSONObject.quote(url) + ";" +
                    "var n=" + JSONObject.quote(guessedName) + ";" +
                    "var m=" + JSONObject.quote(safeMime) + ";" +
                    "if(u.indexOf('data:')===0){if(window.StillAndroid){window.StillAndroid.saveBase64ToDownloads(u,n,m);}return;}" +
                    "fetch(u).then(function(r){return r.blob();}).then(function(b){" +
                    "var fr=new FileReader();" +
                    "fr.onloadend=function(){if(window.StillAndroid&&typeof fr.result==='string'){window.StillAndroid.saveBase64ToDownloads(fr.result,n,b.type||m);}};" +
                    "fr.readAsDataURL(b);" +
                    "}).catch(function(){});" +
                    "})();";
                webView.evaluateJavascript(js, null);
                return;
            }

            if (url.startsWith("http://") || url.startsWith("https://")) {
                try {
                    DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                    request.setMimeType(safeMime);
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null && !cookies.isEmpty()) {
                        request.addRequestHeader("cookie", cookies);
                    }
                    if (userAgent != null && !userAgent.isEmpty()) {
                        request.addRequestHeader("User-Agent", userAgent);
                    }
                    request.setTitle(guessedName);
                    request.setDescription("Downloading from STILL");
                    request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, guessedName);

                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(request);
                        Toast.makeText(this, "Downloading " + guessedName + " to Downloads", Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception ex) {
                    Toast.makeText(this, "Download failed", Toast.LENGTH_SHORT).show();
                }
            }
        });
    }

    @Override
    public void onDestroy() {
        if (liveInstance == this) liveInstance = null;
        volumeSettleHandler.removeCallbacksAndMessages(null);
        if (volumeObserverRegistered && volumeObserver != null) {
            try {
                getContentResolver().unregisterContentObserver(volumeObserver);
            } catch (Exception ignored) {
                // Ignore observer cleanup errors
            }
            volumeObserverRegistered = false;
        }
        if (volumeReceiverRegistered && volumeReceiver != null) {
            try {
                unregisterReceiver(volumeReceiver);
            } catch (Exception ignored) {
                // Ignore receiver cleanup errors
            }
            volumeReceiverRegistered = false;
        }
        try {
            stopService(new Intent(this, SleepAudioService.class));
        } catch (Exception ignored) {
            // Ignore cleanup errors
        }
        super.onDestroy();
    }
}
