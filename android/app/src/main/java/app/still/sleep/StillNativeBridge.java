package app.still.sleep;

import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import androidx.core.content.ContextCompat;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;

public class StillNativeBridge {

    private final MainActivity activity;
    private static volatile boolean audioServiceActive = false;

    public StillNativeBridge(MainActivity activity) {
        this.activity = activity;
    }

    public static void clearAudioServiceActive() {
        audioServiceActive = false;
    }

    @JavascriptInterface
    public void setKeepScreenOn(boolean keepOn) {
        activity.runOnUiThread(() -> {
            if (keepOn) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }

    /** Sleep timer for other apps (YouTube / Spotify): native countdown, fade, standard pause. */
    @JavascriptInterface
    public boolean startExternalSleepTimer(int minutes, int fadeSeconds, String label) {
        try {
            Intent i = new Intent(activity, ExternalSleepTimerService.class)
                .setAction(ExternalSleepTimerService.ACTION_START)
                .putExtra(ExternalSleepTimerService.EXTRA_MINUTES, minutes)
                .putExtra(ExternalSleepTimerService.EXTRA_FADE_SEC, fadeSeconds)
                .putExtra(ExternalSleepTimerService.EXTRA_LABEL, label);
            androidx.core.content.ContextCompat.startForegroundService(activity, i);
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public void cancelExternalSleepTimer() {
        if (ExternalSleepTimerService.remainingSec() < 0) return;
        try {
            Intent i = new Intent(activity, ExternalSleepTimerService.class)
                .setAction(ExternalSleepTimerService.ACTION_CANCEL);
            androidx.core.content.ContextCompat.startForegroundService(activity, i);
        } catch (Exception ignored) {
        }
    }

    @JavascriptInterface
    public long getExternalSleepTimerRemainingSec() {
        return ExternalSleepTimerService.remainingSec();
    }

    @JavascriptInterface
    public void setAudioPlaybackActive(boolean playing, String title) {
        activity.runOnUiThread(() -> {
            if (playing) {
                audioServiceActive = true;
                Intent serviceIntent = new Intent(activity, SleepAudioService.class);
                serviceIntent.setAction(SleepAudioService.ACTION_START);
                serviceIntent.putExtra(
                    SleepAudioService.EXTRA_TITLE,
                    title != null && !title.trim().isEmpty() ? title.trim() : "STILL Sleep Audio"
                );
                try {
                    ContextCompat.startForegroundService(activity, serviceIntent);
                } catch (Exception ignored) {
                    audioServiceActive = false;
                }
            } else {
                if (!audioServiceActive && !SleepAudioService.isRunning) {
                    return;
                }
                audioServiceActive = false;
                stopSleepAudioServiceInternal();
            }
        });
    }

    private void stopSleepAudioServiceInternal() {
        Intent stopIntent = new Intent(activity, SleepAudioService.class);
        stopIntent.setAction(SleepAudioService.ACTION_STOP);
        try {
            // Deliver ACTION_STOP cleanly so SleepAudioService promotes + stops itself
            // without tripping ForegroundServiceDidNotStartInTimeException.
            activity.startService(stopIntent);
        } catch (Exception ex) {
            try {
                activity.stopService(stopIntent);
            } catch (Exception ignored) {
                // Ignore cleanup errors
            }
        }
    }

    @JavascriptInterface
    public double getSystemVolume() {
        return activity.getSystemMediaVolumeNormalized();
    }

    @JavascriptInterface
    public boolean setSystemVolume(double normalized) {
        return activity.setSystemMediaVolume(normalized);
    }

    @JavascriptInterface
    public boolean isExternalMediaActive() {
        return activity.isExternalMediaActive();
    }

    // ---- Native sleep layers (rain / brown / hearth) — see NativeLayerPlayer ----
    @JavascriptInterface
    public boolean layersPrepare(String id, String pcm16Base64, int sampleRate) {
        return NativeLayerPlayer.prepare(id, pcm16Base64, sampleRate);
    }

    @JavascriptInterface
    public boolean layersIsPrepared(String id) {
        return NativeLayerPlayer.isPrepared(id);
    }

    @JavascriptInterface
    public void layersSetLevels(double rain, double brown, double hearth) {
        NativeLayerPlayer.setLevels((float) rain, (float) brown, (float) hearth);
    }

    @JavascriptInterface
    public void layersFadeOut(int seconds) {
        NativeLayerPlayer.fadeOut(seconds);
    }

    @JavascriptInterface
    public void layersStop() {
        NativeLayerPlayer.stopAll();
    }

    // ---- Native 24/7 radio player (FastCast4U / Icecast / Shoutcast) ----
    @JavascriptInterface
    public boolean isRadioSupported() {
        return true;
    }

    @JavascriptInterface
    public boolean radioPlay(String url, String title, double gain, int timerRemainingSec, int fadeSec) {
        if (url == null) return false;
        String trimmed = url.trim();
        if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) {
            return false;
        }
        audioServiceActive = true;
        NativeRadioPlayer.play(
            activity.getApplicationContext(),
            trimmed,
            title,
            (float) gain,
            timerRemainingSec,
            fadeSec
        );
        return true;
    }

    @JavascriptInterface
    public void radioSetVolume(double gain) {
        NativeRadioPlayer.setVolume((float) gain);
    }

    @JavascriptInterface
    public void radioSetTimer(int remainingSec, int fadeSec) {
        NativeRadioPlayer.setTimer(remainingSec, fadeSec);
    }

    @JavascriptInterface
    public void radioStop() {
        NativeRadioPlayer.stop(false);
        activity.runOnUiThread(() -> {
            if (!NativeLayerPlayer.isAnyPlaying() && (audioServiceActive || SleepAudioService.isRunning)) {
                audioServiceActive = false;
                stopSleepAudioServiceInternal();
            }
        });
    }

    @JavascriptInterface
    public void openExternalUrl(String url) {
        if (url == null) return;
        final String trimmed = url.trim();
        if (
            !trimmed.startsWith("https://") &&
            !trimmed.startsWith("http://") &&
            !trimmed.startsWith("spotify:")
        ) {
            return;
        }
        activity.runOnUiThread(() -> {
            try {
                Intent viewIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(trimmed));
                viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(viewIntent);
            } catch (ActivityNotFoundException notFound) {
                if (trimmed.startsWith("spotify:")) {
                    String webFallback = spotifyUriToWebUrl(trimmed);
                    if (webFallback != null) {
                        try {
                            Intent fallbackIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(webFallback));
                            fallbackIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            activity.startActivity(fallbackIntent);
                            return;
                        } catch (Exception ignored) {
                            // Fall through to toast
                        }
                    }
                }
                Toast.makeText(activity, "Could not open link", Toast.LENGTH_SHORT).show();
            } catch (Exception ex) {
                Toast.makeText(activity, "Could not open link", Toast.LENGTH_SHORT).show();
            }
        });
    }

    private String spotifyUriToWebUrl(String uri) {
        String[] parts = uri.split(":");
        for (int i = parts.length - 2; i >= 1; i--) {
            String type = parts[i].toLowerCase();
            String id = parts[i + 1];
            if (
                (type.equals("track") ||
                    type.equals("album") ||
                    type.equals("playlist") ||
                    type.equals("episode") ||
                    type.equals("show")) &&
                !id.isEmpty()
            ) {
                return "https://open.spotify.com/" + type + "/" + id;
            }
        }
        return null;
    }

    @JavascriptInterface
    public boolean saveBase64ToDownloads(String base64Payload, String fileName, String mimeType) {
        if (base64Payload == null || base64Payload.isEmpty()) {
            return false;
        }

        String rawBase64 = base64Payload;
        int commaIndex = rawBase64.indexOf(',');
        if (commaIndex >= 0) {
            rawBase64 = rawBase64.substring(commaIndex + 1);
        }

        byte[] bytes;
        try {
            bytes = Base64.decode(rawBase64, Base64.DEFAULT);
        } catch (IllegalArgumentException ex) {
            return false;
        }

        String safeName = sanitizeFileName(fileName);
        String resolvedMime = (mimeType != null && !mimeType.trim().isEmpty())
            ? mimeType.trim()
            : "application/octet-stream";

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, resolvedMime);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/STILL");
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                ContentResolver resolver = activity.getContentResolver();
                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    return false;
                }

                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) {
                        resolver.delete(uri, null, null);
                        return false;
                    }
                    out.write(bytes);
                    out.flush();
                }

                ContentValues complete = new ContentValues();
                complete.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, complete, null, null);
            } else {
                File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
                if (dir == null) {
                    dir = activity.getFilesDir();
                }
                File targetDir = new File(dir, "STILL");
                if (!targetDir.exists()) {
                    targetDir.mkdirs();
                }
                File outFile = new File(targetDir, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }
            }

            activity.runOnUiThread(() ->
                Toast.makeText(activity, "Saved to Downloads/STILL: " + safeName, Toast.LENGTH_SHORT).show()
            );
            return true;
        } catch (Exception ex) {
            activity.runOnUiThread(() ->
                Toast.makeText(activity, "Could not save download", Toast.LENGTH_SHORT).show()
            );
            return false;
        }
    }

    private String sanitizeFileName(String fileName) {
        if (fileName == null || fileName.trim().isEmpty()) {
            return "STILL-audio.wav";
        }
        String cleaned = fileName.trim().replaceAll("[^a-zA-Z0-9._-]", "-");
        if (cleaned.isEmpty()) {
            return "STILL-audio.wav";
        }
        return cleaned;
    }
}
