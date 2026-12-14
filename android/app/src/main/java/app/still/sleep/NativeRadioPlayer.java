package app.still.sleep;

import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONObject;

/**
 * Native Android live internet radio player (FastCast4U / Shoutcast / Icecast / direct MP3 & AAC).
 * Runs with SleepAudioService's foreground notification + WakeLock + WifiLock + native sleep timer
 * fade-out so playback stays reliable when the phone is locked or in Standby.
 */
public final class NativeRadioPlayer {

    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static final ExecutorService IO_EXECUTOR = Executors.newSingleThreadExecutor();
    private static final AtomicInteger GENERATION = new AtomicInteger(0);
    private static final Pattern PLS_FILE_PATTERN = Pattern.compile("(?i)^File\\d+=(https?://\\S+)");
    private static final Pattern ICY_TITLE_PATTERN = Pattern.compile("StreamTitle='(.*?)';");
    private static final Pattern ICY_TITLE_FALLBACK_PATTERN = Pattern.compile("StreamTitle='([^']*)'");
    private static final int[] RETRY_DELAYS_MS = { 2000, 5000 };

    private static Context appContext;
    private static MediaPlayer mediaPlayer;
    private static AudioManager audioManager;
    private static AudioFocusRequest focusRequest;
    private static WifiManager.WifiLock wifiLock;

    private static String activeRawUrl = "";
    private static String activeResolvedUrl = "";
    private static String activeStationTitle = "Live Radio";
    private static float targetGain = 0.72f;
    private static float duckScale = 1.0f;
    private static long timerEndsAtElapsedMs = 0L;
    private static int fadeWindowSec = 45;
    private static boolean nativeLayersFadeTriggered = false;
    private static boolean isPreparedPlaying = false;
    private static boolean pausedByTransientFocus = false;
    private static int retryCount = 0;
    private static String lastEmittedMetaTitle = "";

    private static final AudioManager.OnAudioFocusChangeListener FOCUS_LISTENER = focusChange -> {
        final int gen = GENERATION.get();
        if (mediaPlayer == null && !isPreparedPlaying) return;
        switch (focusChange) {
            case AudioManager.AUDIOFOCUS_LOSS:
                MAIN_HANDLER.post(() -> {
                    if (GENERATION.get() != gen) return;
                    stopInternal(gen, true, true, "paused");
                });
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT:
                MAIN_HANDLER.post(() -> {
                    if (GENERATION.get() != gen || mediaPlayer == null) return;
                    try {
                        if (mediaPlayer.isPlaying()) {
                            mediaPlayer.pause();
                            pausedByTransientFocus = true;
                            emitState("buffering", "audio-focus-transient");
                        }
                    } catch (Exception ignored) {
                    }
                });
                break;
            case AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK:
                MAIN_HANDLER.post(() -> {
                    if (GENERATION.get() != gen) return;
                    duckScale = 0.25f;
                    applyCurrentVolume();
                });
                break;
            case AudioManager.AUDIOFOCUS_GAIN:
                MAIN_HANDLER.post(() -> {
                    if (GENERATION.get() != gen) return;
                    duckScale = 1.0f;
                    if (pausedByTransientFocus && mediaPlayer != null) {
                        pausedByTransientFocus = false;
                        try {
                            mediaPlayer.start();
                            emitState("playing", null);
                        } catch (Exception ignored) {
                        }
                    }
                    applyCurrentVolume();
                });
                break;
            default:
                break;
        }
    };

    private static final Runnable TIMER_TICK = new Runnable() {
        @Override
        public void run() {
            final int gen = GENERATION.get();
            if (mediaPlayer == null || timerEndsAtElapsedMs <= 0L) return;
            long leftMs = timerEndsAtElapsedMs - SystemClock.elapsedRealtime();
            if (leftMs <= 0L) {
                NativeLayerPlayer.stopAll();
                stopInternal(gen, true, true, "timer-ended");
                return;
            }
            if (fadeWindowSec > 0 && leftMs <= fadeWindowSec * 1000L && !nativeLayersFadeTriggered) {
                nativeLayersFadeTriggered = true;
                NativeLayerPlayer.fadeOut(fadeWindowSec);
            }
            applyCurrentVolume();
            MAIN_HANDLER.postDelayed(this, 500L);
        }
    };

    private static final Runnable ICY_META_TICK = new Runnable() {
        @Override
        public void run() {
            final int gen = GENERATION.get();
            final String urlCopy = activeResolvedUrl;
            if (!isPreparedPlaying || urlCopy == null || urlCopy.isEmpty()) return;
            IO_EXECUTOR.execute(() -> peekIcyMetadata(gen, urlCopy));
            MAIN_HANDLER.postDelayed(this, 25_000L);
        }
    };

    private NativeRadioPlayer() {}

    public static synchronized boolean isActive() {
        return mediaPlayer != null;
    }

    public static void play(
        Context ctx,
        String rawUrl,
        String title,
        float gain,
        int timerRemainingSec,
        int fadeSec
    ) {
        if (ctx == null || rawUrl == null || rawUrl.trim().isEmpty()) {
            emitState("error", "invalid-url");
            return;
        }
        final Context safeCtx = ctx.getApplicationContext();
        final String cleanUrl = rawUrl.trim();
        final String cleanTitle = (title != null && !title.trim().isEmpty())
            ? title.trim()
            : "Live Radio";
        final float safeGain = clamp01(gain);
        final int safeFade = Math.max(0, Math.min(120, fadeSec));

        final int gen = GENERATION.incrementAndGet();
        MAIN_HANDLER.post(() -> {
            appContext = safeCtx;
            releasePlayerOnly();
            activeRawUrl = cleanUrl;
            activeResolvedUrl = cleanUrl;
            activeStationTitle = cleanTitle;
            targetGain = safeGain;
            duckScale = 1.0f;
            fadeWindowSec = safeFade;
            timerEndsAtElapsedMs = timerRemainingSec > 0
                ? SystemClock.elapsedRealtime() + timerRemainingSec * 1000L
                : 0L;
            nativeLayersFadeTriggered = false;
            isPreparedPlaying = false;
            pausedByTransientFocus = false;
            retryCount = 0;
            lastEmittedMetaTitle = "";

            emitState("buffering", null);
            acquireWifiLock(safeCtx);
            requestAudioFocus(safeCtx);
            startForegroundService(safeCtx, cleanTitle);

            IO_EXECUTOR.execute(() -> {
                String resolved = resolvePlaylistIfNeeded(cleanUrl);
                if (GENERATION.get() != gen) return;
                MAIN_HANDLER.post(() -> {
                    if (GENERATION.get() != gen) return;
                    activeResolvedUrl = resolved;
                    startMediaPlayer(gen, resolved);
                });
            });
        });
    }

    public static void setVolume(float gain) {
        final float safeGain = clamp01(gain);
        MAIN_HANDLER.post(() -> {
            targetGain = safeGain;
            applyCurrentVolume();
        });
    }

    public static void setTimer(int remainingSec, int fadeSec) {
        final int safeFade = Math.max(0, Math.min(120, fadeSec));
        MAIN_HANDLER.post(() -> {
            MAIN_HANDLER.removeCallbacks(TIMER_TICK);
            fadeWindowSec = safeFade;
            nativeLayersFadeTriggered = false;
            if (remainingSec > 0) {
                timerEndsAtElapsedMs = SystemClock.elapsedRealtime() + remainingSec * 1000L;
                if (mediaPlayer != null) {
                    MAIN_HANDLER.postDelayed(TIMER_TICK, 500L);
                }
            } else {
                timerEndsAtElapsedMs = 0L;
            }
            applyCurrentVolume();
        });
    }

    public static void stop(boolean fromNotification) {
        final int gen = GENERATION.incrementAndGet();
        MAIN_HANDLER.post(() ->
            stopInternal(gen, fromNotification, false, fromNotification ? "stopped-from-notification" : null)
        );
    }

    private static void startMediaPlayer(int gen, String streamUrl) {
        if (GENERATION.get() != gen || appContext == null) return;
        releasePlayerOnly();
        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build()
            );
            mp.setWakeMode(appContext, PowerManager.PARTIAL_WAKE_LOCK);
            mp.setDataSource(streamUrl);
            mp.setOnPreparedListener(player -> {
                if (GENERATION.get() != gen) {
                    try { player.release(); } catch (Exception ignored) { }
                    return;
                }
                retryCount = 0;
                isPreparedPlaying = true;
                applyCurrentVolume();
                try {
                    player.start();
                    emitState("playing", null);
                    MAIN_HANDLER.removeCallbacks(TIMER_TICK);
                    if (timerEndsAtElapsedMs > 0L) {
                        MAIN_HANDLER.postDelayed(TIMER_TICK, 500L);
                    }
                    MAIN_HANDLER.removeCallbacks(ICY_META_TICK);
                    MAIN_HANDLER.postDelayed(ICY_META_TICK, 1500L);
                } catch (Exception ex) {
                    handlePlaybackFailure(gen, "start-failed");
                }
            });
            mp.setOnInfoListener((player, what, extra) -> {
                if (GENERATION.get() != gen) return false;
                if (what == MediaPlayer.MEDIA_INFO_BUFFERING_START) {
                    emitState("buffering", null);
                } else if (what == MediaPlayer.MEDIA_INFO_BUFFERING_END) {
                    emitState("playing", null);
                }
                return false;
            });
            mp.setOnErrorListener((player, what, extra) -> {
                if (GENERATION.get() != gen) return true;
                handlePlaybackFailure(gen, "media-error-" + what);
                return true;
            });
            mp.setOnCompletionListener(player -> {
                if (GENERATION.get() != gen) return;
                handlePlaybackFailure(gen, "stream-ended");
            });
            mediaPlayer = mp;
            mp.prepareAsync();
        } catch (Exception ex) {
            handlePlaybackFailure(gen, "prepare-exception");
        }
    }

    private static void handlePlaybackFailure(int gen, String reason) {
        if (GENERATION.get() != gen) return;
        isPreparedPlaying = false;
        MAIN_HANDLER.removeCallbacks(ICY_META_TICK);
        releasePlayerOnly();
        if (retryCount < RETRY_DELAYS_MS.length && activeResolvedUrl != null && !activeResolvedUrl.isEmpty()) {
            int delayMs = RETRY_DELAYS_MS[retryCount++];
            emitState("buffering", reason);
            MAIN_HANDLER.postDelayed(() -> {
                if (GENERATION.get() != gen) return;
                startMediaPlayer(gen, activeResolvedUrl);
            }, delayMs);
            return;
        }
        stopInternal(gen, true, true, "error:" + reason);
    }

    private static void stopInternal(
        int gen,
        boolean stopForegroundService,
        boolean emitStoppedState,
        String statePayload
    ) {
        MAIN_HANDLER.removeCallbacks(TIMER_TICK);
        MAIN_HANDLER.removeCallbacks(ICY_META_TICK);
        isPreparedPlaying = false;
        pausedByTransientFocus = false;
        timerEndsAtElapsedMs = 0L;
        nativeLayersFadeTriggered = false;
        retryCount = 0;
        lastEmittedMetaTitle = "";
        releasePlayerOnly();
        abandonAudioFocus();
        releaseWifiLock();

        if (stopForegroundService && appContext != null) {
            try {
                Intent stopIntent = new Intent(appContext, SleepAudioService.class);
                stopIntent.setAction(SleepAudioService.ACTION_STOP);
                appContext.startService(stopIntent);
            } catch (Exception ignored) {
            }
        }
        if (emitStoppedState && statePayload != null) {
            if (statePayload.startsWith("error:")) {
                emitState("error", statePayload.substring("error:".length()));
            } else {
                emitState(statePayload, null);
            }
        }
    }

    private static void releasePlayerOnly() {
        MediaPlayer mp = mediaPlayer;
        mediaPlayer = null;
        if (mp != null) {
            try { mp.reset(); } catch (Exception ignored) { }
            try { mp.release(); } catch (Exception ignored) { }
        }
    }

    private static void applyCurrentVolume() {
        MediaPlayer mp = mediaPlayer;
        if (mp == null) return;
        float fadeFactor = 1.0f;
        if (timerEndsAtElapsedMs > 0L && fadeWindowSec > 0) {
            long leftMs = Math.max(0L, timerEndsAtElapsedMs - SystemClock.elapsedRealtime());
            float winMs = fadeWindowSec * 1000f;
            if (leftMs < winMs) {
                fadeFactor = Math.max(0.01f, (float) Math.pow(leftMs / winMs, 1.35));
            }
        }
        float effective = Math.max(0f, Math.min(1f, targetGain * duckScale * fadeFactor));
        try {
            mp.setVolume(effective, effective);
        } catch (Exception ignored) {
        }
    }

    private static String resolvePlaylistIfNeeded(String urlStr) {
        String lower = urlStr.toLowerCase(Locale.US);
        String pathPart = lower.split("\\?")[0];
        boolean isPls = pathPart.endsWith(".pls");
        boolean isM3u = pathPart.endsWith(".m3u");
        if (!isPls && !isM3u) return urlStr;

        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(4000);
            conn.setRequestProperty("User-Agent", "STILL-Radio/1.0");
            if (conn.getResponseCode() >= 400) return urlStr;

            StringBuilder sb = new StringBuilder();
            try (BufferedReader reader = new BufferedReader(
                new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8)
            )) {
                char[] buf = new char[1024];
                int n;
                int total = 0;
                while (total < 16_384 && (n = reader.read(buf)) != -1) {
                    sb.append(buf, 0, n);
                    total += n;
                }
            }
            String body = sb.toString();
            String[] lines = body.split("\\r?\\n");
            for (String rawLine : lines) {
                String line = rawLine.trim();
                if (line.isEmpty()) continue;
                if (isPls) {
                    Matcher m = PLS_FILE_PATTERN.matcher(line);
                    if (m.find()) {
                        return m.group(1);
                    }
                } else {
                    if (line.startsWith("#EXT-X-")) {
                        // HLS manifest — hand directly to MediaPlayer
                        return urlStr;
                    }
                    if (!line.startsWith("#") && (line.startsWith("http://") || line.startsWith("https://"))) {
                        return line;
                    }
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
        return urlStr;
    }

    private static void peekIcyMetadata(int gen, String urlStr) {
        if (GENERATION.get() != gen) return;
        String lowerPath = urlStr.toLowerCase(Locale.US).split("\\?")[0];
        if (lowerPath.endsWith(".m3u8")) return;

        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(4000);
            conn.setReadTimeout(10_000);
            conn.setRequestProperty("Icy-MetaData", "1");
            conn.setRequestProperty("User-Agent", "STILL-Radio/1.0");
            if (conn.getResponseCode() >= 400) return;

            String icyName = conn.getHeaderField("icy-name");
            String metaintHeader = conn.getHeaderField("icy-metaint");
            String streamTitle = "";

            if (metaintHeader != null) {
                int metaint = Integer.parseInt(metaintHeader.trim());
                if (metaint > 0 && metaint <= 65_536) {
                    InputStream in = conn.getInputStream();
                    int remaining = metaint;
                    byte[] skipBuf = new byte[4096];
                    while (remaining > 0) {
                        int read = in.read(skipBuf, 0, Math.min(skipBuf.length, remaining));
                        if (read == -1) return;
                        remaining -= read;
                    }
                    int lenByte = in.read();
                    if (lenByte > 0) {
                        int metaLen = lenByte * 16;
                        byte[] metaBuf = new byte[metaLen];
                        int pos = 0;
                        while (pos < metaLen) {
                            int r = in.read(metaBuf, pos, metaLen - pos);
                            if (r == -1) break;
                            pos += r;
                        }
                        String metaStr = new String(metaBuf, 0, pos, StandardCharsets.UTF_8);
                        Matcher matcher = ICY_TITLE_PATTERN.matcher(metaStr);
                        boolean found = matcher.find();
                        if (!found) {
                            matcher = ICY_TITLE_FALLBACK_PATTERN.matcher(metaStr);
                            found = matcher.find();
                        }
                        if (found) {
                            String candidate = matcher.group(1);
                            if (candidate != null) {
                                streamTitle = candidate.trim();
                            }
                        }
                    }
                }
            }

            if (GENERATION.get() != gen) return;
            final String cleanStation = icyName != null ? icyName.trim() : "";
            final String finalTitle = !streamTitle.isEmpty() ? streamTitle : "";
            if (!finalTitle.isEmpty() && !finalTitle.equals(lastEmittedMetaTitle)) {
                lastEmittedMetaTitle = finalTitle;
                JSONObject payload = new JSONObject();
                payload.put("title", finalTitle);
                if (!cleanStation.isEmpty()) payload.put("station", cleanStation);
                MainActivity.notifyWebFromService("still-native-radio-meta", payload.toString());

                MAIN_HANDLER.post(() -> {
                    if (GENERATION.get() != gen || appContext == null || !isPreparedPlaying) return;
                    try {
                        Intent updateIntent = new Intent(appContext, SleepAudioService.class);
                        updateIntent.setAction(SleepAudioService.ACTION_UPDATE_TITLE);
                        updateIntent.putExtra(
                            SleepAudioService.EXTRA_TITLE,
                            activeStationTitle + " · " + finalTitle
                        );
                        appContext.startService(updateIntent);
                    } catch (Exception ignored) {
                    }
                });
            }
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static void startForegroundService(Context ctx, String title) {
        try {
            Intent intent = new Intent(ctx, SleepAudioService.class);
            intent.setAction(SleepAudioService.ACTION_START);
            intent.putExtra(SleepAudioService.EXTRA_TITLE, title);
            androidx.core.content.ContextCompat.startForegroundService(ctx, intent);
        } catch (Exception ignored) {
        }
    }

    private static void requestAudioFocus(Context ctx) {
        try {
            audioManager = (AudioManager) ctx.getSystemService(Context.AUDIO_SERVICE);
            if (audioManager == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(
                        new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_MEDIA)
                            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                            .build()
                    )
                    .setOnAudioFocusChangeListener(FOCUS_LISTENER)
                    .build();
                audioManager.requestAudioFocus(focusRequest);
            } else {
                audioManager.requestAudioFocus(
                    FOCUS_LISTENER,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN
                );
            }
        } catch (Exception ignored) {
        }
    }

    private static void abandonAudioFocus() {
        try {
            if (audioManager == null) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && focusRequest != null) {
                audioManager.abandonAudioFocusRequest(focusRequest);
            } else {
                audioManager.abandonAudioFocus(FOCUS_LISTENER);
            }
        } catch (Exception ignored) {
        }
        focusRequest = null;
    }

    private static void acquireWifiLock(Context ctx) {
        releaseWifiLock();
        try {
            WifiManager wm = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                wifiLock = wm.createWifiLock(resolveWifiLockMode(), "STILL::RadioWifiLock");
                wifiLock.setReferenceCounted(false);
                wifiLock.acquire();
            }
        } catch (Exception ignored) {
        }
    }

    @SuppressWarnings("deprecation")
    private static int resolveWifiLockMode() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
            ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
            : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
    }

    private static void releaseWifiLock() {
        try {
            if (wifiLock != null && wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (Exception ignored) {
        }
        wifiLock = null;
    }

    private static void emitState(String state, String detail) {
        try {
            JSONObject payload = new JSONObject();
            payload.put("state", state);
            if (detail != null && !detail.isEmpty()) {
                payload.put("detail", detail);
            }
            MainActivity.notifyWebFromService("still-native-radio-state", payload.toString());
        } catch (Exception ignored) {
        }
    }

    private static float clamp01(float v) {
        if (!Float.isFinite(v)) return 0.68f;
        return Math.max(0f, Math.min(1f, v));
    }
}
