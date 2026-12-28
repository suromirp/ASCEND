package app.ascend.training;

import android.app.NotificationManager;
import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// The rest bell of Forge (src/utils/restBell.ts via src/integrations/deviceShell.ts): other audio, such as your
// music, goes softer while the bell sounds. Asks for audio focus with ducking
// (AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK) and gives it back after the requested time; Android restores the other
// audio itself. No permission, no network. minSdk is 26, so AudioFocusRequest exists.
@CapacitorPlugin(name = "AudioFocus")
public class AudioFocusPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private AudioFocusRequest current;
    private final Runnable release = this::abandon;

    // All on the main thread, like the release, so a new request and a release cannot cross.
    @PluginMethod
    public void duck(PluginCall call) {
        // The limit is DUCK_MAX_MS in src/engine/settings/restSounds.ts.
        int ms = Math.max(200, Math.min(8000, call.getInt("ms", 2000)));
        handler.post(() -> request(ms));
        call.resolve();
    }

    // For the sound of the opening screen (src/utils/openingSound.ts), which nobody asked for: only when the phone rings
    // aloud, is not on do not disturb, is not in a call and plays nothing else. Reading this needs no permission.
    @PluginMethod
    public void room(PluginCall call) {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        NotificationManager notices = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        boolean free = audio != null && audio.getRingerMode() == AudioManager.RINGER_MODE_NORMAL && audio.getMode() == AudioManager.MODE_NORMAL
            && !audio.isMusicActive()
            && notices != null && notices.getCurrentInterruptionFilter() == NotificationManager.INTERRUPTION_FILTER_ALL;
        call.resolve(new JSObject().put("free", free));
    }

    private void request(int ms) {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio == null) return;
        handler.removeCallbacks(release);
        if (current == null) {
            AudioAttributes attrs = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            current = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                .setAudioAttributes(attrs)
                .setOnAudioFocusChangeListener(change -> { })
                .build();
            audio.requestAudioFocus(current);
        }
        handler.postDelayed(release, ms);
    }

    private void abandon() {
        AudioManager audio = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        if (audio != null && current != null) audio.abandonAudioFocusRequest(current);
        current = null;
    }

    @Override
    protected void handleOnDestroy() {
        handler.removeCallbacks(release);
        abandon();
    }
}
