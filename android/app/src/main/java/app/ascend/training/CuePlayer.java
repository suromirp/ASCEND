package app.ascend.training;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Bundle;
import android.os.Handler;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

// Plays one cue: a sound from the web app or a word by the voice of the phone, in the ear of that side, while other
// audio goes softer. Everything runs on the thread of the handler it gets.
final class CuePlayer {
    static final class Sound {
        final WavSound wav;
        final String say;
        /** -1 is left, 1 is right. */
        final float pan;

        Sound(WavSound wav, String say, float pan) {
            this.wav = wav;
            this.say = say;
            this.pan = Math.max(-1, Math.min(1, pan));
        }
    }

    private static final long[] LEFT = {0, 550};
    private static final long[] RIGHT = {0, 160, 160, 160};
    private static final long[] ATTENTION = {0, 250, 150, 250, 150, 250};
    private static final long[] SHORT = {0, 100};
    // A voice that never answers may not keep your music soft.
    private static final long SPEAK_LIMIT_MS = 4000;

    private final Context context;
    private final Handler handler;
    private final Map<String, Sound> sounds;
    private final boolean vibrate;
    private final AudioManager audio;
    private final AudioFocusRequest focus;
    private final AudioAttributes attributes;
    private final Runnable finish = this::finish;
    private final Runnable silentVoice = this::silentVoice;
    private TextToSpeech voice;
    private boolean voiceReady;
    private AudioTrack track;
    private Sound speaking;
    private int turn;
    private boolean released;

    CuePlayer(Context context, Handler handler, Map<String, Sound> sounds, boolean vibrate, String language) {
        this.context = context.getApplicationContext();
        this.handler = handler;
        this.sounds = new HashMap<>(sounds);
        this.vibrate = vibrate;
        audio = (AudioManager) this.context.getSystemService(Context.AUDIO_SERVICE);
        attributes = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build();
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(attributes)
            .setOnAudioFocusChangeListener(change -> { }, handler)
            .build();
        for (Sound sound : sounds.values()) {
            if (sound.say == null) continue;
            startVoice(language);
            break;
        }
    }

    private void startVoice(String language) {
        voice = new TextToSpeech(context, status -> handler.post(() -> {
            if (released || status != TextToSpeech.SUCCESS || voice == null) return;
            int known = voice.setLanguage(Locale.forLanguageTag(language));
            voiceReady = known >= TextToSpeech.LANG_AVAILABLE;
            voice.setAudioAttributes(attributes);
        }));
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { handler.post(() -> spoken(id, true)); }
            @Override public void onError(String id) { handler.post(() -> spoken(id, false)); }
            @Override public void onError(String id, int code) { handler.post(() -> spoken(id, false)); }
        });
    }

    void play(String key) {
        if (released) return;
        if (vibrate) buzz(key);
        Sound sound = sounds.get(key);
        if (sound == null || (sound.wav == null && sound.say == null)) return;
        stopSound();
        // Refused while you are on the phone: then a vibration, also when you had that off.
        if (audio == null || audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            finish();
            if (!vibrate) buzz(key);
            return;
        }
        if (sound.say != null && voiceReady && speak(sound)) return;
        playWav(sound);
    }

    private boolean speak(Sound sound) {
        String id = String.valueOf(++turn);
        Bundle params = new Bundle();
        params.putFloat(TextToSpeech.Engine.KEY_PARAM_PAN, sound.pan);
        voice.playSilentUtterance(WavSound.LEAD_IN_MS, TextToSpeech.QUEUE_FLUSH, null);
        if (voice.speak(sound.say, TextToSpeech.QUEUE_ADD, params, id) != TextToSpeech.SUCCESS) return false;
        speaking = sound;
        // Late is better than nothing: the tone of the same cue.
        handler.postDelayed(silentVoice, SPEAK_LIMIT_MS);
        return true;
    }

    private void spoken(String id, boolean good) {
        if (released || speaking == null || !String.valueOf(turn).equals(id)) return;
        Sound sound = speaking;
        speaking = null;
        handler.removeCallbacks(silentVoice);
        if (good) finish();
        else {
            voice.stop();
            playWav(sound);
        }
    }

    // It does not get another chance: every next cue would be just as late.
    private void silentVoice() {
        voiceReady = false;
        spoken(String.valueOf(turn), false);
    }

    private void playWav(Sound sound) {
        if (sound.wav == null) {
            finish();
            return;
        }
        WavSound wav = sound.wav;
        try {
            track = new AudioTrack.Builder()
                .setAudioAttributes(attributes)
                .setAudioFormat(new AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(wav.sampleRate)
                    .setChannelMask(wav.channels == 1 ? AudioFormat.CHANNEL_OUT_MONO : AudioFormat.CHANNEL_OUT_STEREO)
                    .build())
                .setTransferMode(AudioTrack.MODE_STATIC)
                .setBufferSizeInBytes(wav.samples.length)
                .build();
            track.write(wav.samples, 0, wav.samples.length);
            track.play();
            handler.postDelayed(finish, wav.durationMs() + 250L);
        } catch (IllegalStateException | IllegalArgumentException | UnsupportedOperationException e) {
            finish();
        }
    }

    private void buzz(String key) {
        Vibrator vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator == null || !vibrator.hasVibrator()) return;
        long[] pattern = SHORT;
        if (key.startsWith("left")) pattern = LEFT;
        else if (key.startsWith("right")) pattern = RIGHT;
        else if (key.equals("around") || key.equals(RouteFollower.OFF) || key.equals(RouteFollower.LOST) || key.equals(RouteFollower.STOP)) pattern = ATTENTION;
        // As an alarm it also comes through with the screen off and in the quiet mode of the phone.
        vibrator.vibrate(VibrationEffect.createWaveform(pattern, -1),
            new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
    }

    private void stopSound() {
        handler.removeCallbacks(finish);
        handler.removeCallbacks(silentVoice);
        speaking = null;
        if (voice != null) voice.stop();
        if (track != null) {
            track.release();
            track = null;
        }
    }

    private void finish() {
        stopSound();
        if (audio != null) audio.abandonAudioFocusRequest(focus);
    }

    /** Lets a last sound finish and then gives everything back. */
    void releaseAfter(long ms) {
        handler.postDelayed(this::release, ms);
    }

    void release() {
        if (released) return;
        finish();
        released = true;
        if (voice != null) voice.shutdown();
        voice = null;
    }

}
