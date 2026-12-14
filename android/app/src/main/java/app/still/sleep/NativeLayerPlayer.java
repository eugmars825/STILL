package app.still.sleep;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Handler;
import android.os.Looper;
import android.util.Base64;

/**
 * STILL's rain / brown / hearth layers, played natively so they keep going with the screen
 * locked (the WebView's Web Audio stops when the app is hidden).
 *
 * Each layer is a seamless PCM loop rendered once by the web app, played by a static-mode
 * AudioTrack with infinite loop points (gapless). AudioTrack never requests audio focus, so the
 * layers mix underneath the YouTube or Spotify app instead of pausing them.
 */
public final class NativeLayerPlayer {

    private static final String[] IDS = { "rain", "brown", "hearth" };
    private static final AudioTrack[] tracks = new AudioTrack[3];
    private static final float[] volumes = new float[3];
    private static final Handler handler = new Handler(Looper.getMainLooper());
    private static int fadeToken = 0;

    private NativeLayerPlayer() {}

    private static int indexOf(String id) {
        for (int i = 0; i < IDS.length; i++) if (IDS[i].equals(id)) return i;
        return -1;
    }

    /** pcm16Base64: mono 16-bit little-endian PCM of one seamless loop. */
    public static synchronized boolean prepare(String id, String pcm16Base64, int sampleRate) {
        int i = indexOf(id);
        if (i < 0 || pcm16Base64 == null || sampleRate < 8000) return false;
        try {
            byte[] pcm = Base64.decode(pcm16Base64, Base64.DEFAULT);
            int frames = pcm.length / 2;
            if (frames < sampleRate / 2) return false;
            AudioTrack t = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build())
                .setAudioFormat(new AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(sampleRate)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build())
                .setTransferMode(AudioTrack.MODE_STATIC)
                .setBufferSizeInBytes(frames * 2)
                .build();
            t.write(pcm, 0, frames * 2);
            t.setLoopPoints(0, frames, -1);
            t.setVolume(0f);
            AudioTrack old = tracks[i];
            tracks[i] = t;
            volumes[i] = 0f;
            if (old != null) {
                try { old.stop(); } catch (Exception ignored) { }
                old.release();
            }
            return true;
        } catch (Throwable e) {
            return false;
        }
    }

    public static synchronized boolean isPrepared(String id) {
        int i = indexOf(id);
        return i >= 0 && tracks[i] != null;
    }

    /** Linear amplitudes 0..1 for rain, brown, hearth. 0 pauses that layer. */
    public static synchronized void setLevels(float rain, float brown, float hearth) {
        fadeToken++; // a new level cancels any running fade
        float[] next = { rain, brown, hearth };
        for (int i = 0; i < 3; i++) apply(i, next[i]);
    }

    private static void apply(int i, float vol) {
        AudioTrack t = tracks[i];
        if (t == null) return;
        float v = Math.max(0f, Math.min(1f, Float.isNaN(vol) ? 0f : vol));
        volumes[i] = v;
        try {
            t.setVolume(v);
            if (v > 0f && t.getPlayState() != AudioTrack.PLAYSTATE_PLAYING) t.play();
            else if (v <= 0f && t.getPlayState() == AudioTrack.PLAYSTATE_PLAYING) t.pause();
        } catch (Exception ignored) { }
    }

    public static synchronized boolean isAnyPlaying() {
        for (int i = 0; i < 3; i++) if (tracks[i] != null && volumes[i] > 0f) return true;
        return false;
    }

    public static synchronized int getActiveTrackCount() {
        int count = 0;
        for (int i = 0; i < 3; i++) {
            AudioTrack t = tracks[i];
            if (t != null && volumes[i] > 0f && t.getPlayState() == AudioTrack.PLAYSTATE_PLAYING) {
                count++;
            }
        }
        return count;
    }

    /** Fades all layers to silence over the given seconds, then pauses them. */
    public static synchronized void fadeOut(int seconds) {
        final int token = ++fadeToken;
        final float[] start = volumes.clone();
        final int steps = Math.max(1, seconds * 4);
        for (int s = 1; s <= steps; s++) {
            final float k = 1f - (float) s / steps;
            handler.postDelayed(() -> {
                synchronized (NativeLayerPlayer.class) {
                    if (token != fadeToken) return;
                    for (int i = 0; i < 3; i++) apply(i, start[i] * k);
                }
            }, s * 250L);
        }
    }

    public static synchronized void stopAll() {
        fadeToken++;
        for (int i = 0; i < 3; i++) apply(i, 0f);
    }
}
