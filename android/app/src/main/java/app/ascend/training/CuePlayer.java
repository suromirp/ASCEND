package app.ascend.training;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioTrack;
import android.os.Bundle;
import android.os.Handler;
import android.os.SystemClock;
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
        /** The same with "{m}" for the metres to the turn; null when the web app gives none. */
        final String sayAt;
        /** -1 is left, 1 is right. */
        final float pan;

        Sound(WavSound wav, String say, String sayAt, float pan) {
            this.wav = wav;
            this.say = say;
            this.sayAt = sayAt;
            this.pan = Math.max(-1, Math.min(1, pan));
        }

        String words(int metres) { return sayAt == null || metres <= 0 ? say : sayAt.replace("{m}", String.valueOf(metres)); }
    }

    /** For the log of the test mode: `how` is voice, tone, buzz, muted, quiet, refused or failed. */
    interface Heard { void heard(String key, String how, String said); }

    private static final long[] LEFT = {0, 550};
    private static final long[] RIGHT = {0, 160, 160, 160};
    private static final long[] ATTENTION = {0, 250, 150, 250, 150, 250};
    /** Another step of your training: one long one, so that it is never taken for a turn. */
    private static final long[] STEP = {0, 800};
    private static final long[] SHORT = {0, 100};
    // A voice that never answers may not keep your music soft.
    private static final long SPEAK_LIMIT_MS = 4000;
    // Once it speaks it may finish: with the metres it is a longer sentence.
    private static final long FINISH_LIMIT_MS = 8000;
    // A step of your training is longer still, and a voice you set to slow takes about this much per letter.
    private static final long LETTER_LIMIT_MS = 150;
    private static final double BEFORE_NUMBER_SEC = 0.3;
    private static final double TONE_START_SEC = 0.6;
    private static final double MAX_START_SEC = 2;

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
    /** Turns are words too. A step always is, so a voice alone does not say how a turn sounds. */
    private final boolean turnsSpoken;
    private boolean voiceKnown;
    private Heard to = (key, how, said) -> { };
    private String playing = "";
    private String saying;
    private long askedMs;
    // Unknown until it spoke once, and the first sentence is the slowest: so the first cue says no metres.
    private double waitSec = Double.POSITIVE_INFINITY;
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
        boolean words = false;
        boolean turns = false;
        for (Map.Entry<String, Sound> entry : sounds.entrySet()) {
            if (entry.getValue().say == null) continue;
            words = true;
            turns |= isTurn(entry.getKey());
        }
        turnsSpoken = turns;
        if (words) startVoice(language);
    }

    /** Not a step of your training, nor why a new route is long or turns you round: those are words with every choice of sound. */
    static boolean isTurn(String key) { return !StepClock.isKey(key) && !key.equals("longer") && !key.equals("aroundLonger") && !key.equals("aroundBack"); }

    private void startVoice(String language) {
        voice = new TextToSpeech(context, status -> handler.post(() -> {
            if (released || voice == null) return;
            voiceKnown = true;
            if (status != TextToSpeech.SUCCESS) return;
            int known = voice.setLanguage(Locale.forLanguageTag(language));
            voiceReady = known >= TextToSpeech.LANG_AVAILABLE;
            voice.setAudioAttributes(attributes);
        }));
        voice.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { handler.post(() -> speaks(id)); }
            @Override public void onDone(String id) { handler.post(() -> spoken(id, true)); }
            @Override public void onError(String id) { handler.post(() -> spoken(id, false)); }
            @Override public void onError(String id, int code) { handler.post(() -> spoken(id, false)); }
        });
    }

    void tell(Heard heard) { to = heard; }

    /** Whether the phone has answered about its voice, and that voice speaks this language. */
    boolean voiceKnown() { return voiceKnown; }
    boolean voiceReady() { return voiceReady; }

    /** Still starting: what you say now would be a tone. */
    boolean voiceComing() { return voice != null && !voiceKnown; }

    /** From the cue to the number, as long as it took the last time. */
    double voiceWaitSec() { return waitSec; }

    /** Nothing to hear and nothing to feel. */
    boolean silent() { return sounds.isEmpty() && !vibrate; }

    /** From the call to the first sound you hear in wireless earbuds. */
    double startSec() { return turnsSpoken && voiceReady ? Math.min(MAX_START_SEC, waitSec) : TONE_START_SEC; }

    /** `metres` to the turn, or 0 when that is not sure. */
    void play(String key, int metres) {
        if (released) return;
        playing = key;
        Sound sound = sounds.get(key);
        // A web part from before this word.
        if (sound == null && key.equals(RouteFollower.WRONG_WAY)) sound = sounds.get(RouteFollower.OFF);
        // Straight across a roundabout is only a word; a vibration or a tone would say that you turn.
        if (key.equals("roundStraight") && (sound == null || sound.say == null || !voiceReady)) {
            to.heard(key, "quiet", null);
            return;
        }
        if (vibrate && !key.equals("roundStraight")) buzz(key);
        if (sound == null || (sound.wav == null && sound.say == null)) {
            to.heard(key, vibrate ? "buzz" : sounds.isEmpty() ? "muted" : "failed", null);
            return;
        }
        stopSound();
        // Refused while you are on the phone: then a vibration, also when you had that off.
        if (audio == null || audio.requestAudioFocus(focus) != AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
            finish();
            if (!vibrate) buzz(key);
            to.heard(key, "refused", null);
            return;
        }
        if (sound.say != null && voiceReady && speak(sound, sound.words(metres))) return;
        playWav(sound);
    }

    private boolean speak(Sound sound, String words) {
        String id = String.valueOf(++turn);
        askedMs = SystemClock.elapsedRealtime();
        Bundle params = new Bundle();
        params.putFloat(TextToSpeech.Engine.KEY_PARAM_PAN, sound.pan);
        voice.playSilentUtterance(WavSound.LEAD_IN_MS, TextToSpeech.QUEUE_FLUSH, null);
        if (voice.speak(words, TextToSpeech.QUEUE_ADD, params, id) != TextToSpeech.SUCCESS) return false;
        speaking = sound;
        saying = words;
        // Late is better than nothing: the tone of the same cue.
        handler.postDelayed(silentVoice, SPEAK_LIMIT_MS);
        return true;
    }

    private void speaks(String id) {
        if (released || speaking == null || !String.valueOf(turn).equals(id)) return;
        handler.removeCallbacks(silentVoice);
        handler.postDelayed(silentVoice, Math.max(FINISH_LIMIT_MS, saying.length() * LETTER_LIMIT_MS));
        waitSec = (SystemClock.elapsedRealtime() - askedMs) / 1000.0 + BEFORE_NUMBER_SEC;
        to.heard(playing, "voice", saying);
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
            to.heard(playing, "failed", null);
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
            to.heard(playing, "tone", null);
            handler.postDelayed(finish, wav.durationMs() + 250L);
        } catch (IllegalStateException | IllegalArgumentException | UnsupportedOperationException e) {
            to.heard(playing, "failed", null);
            finish();
        }
    }

    private void buzz(String key) {
        Vibrator vibrator = (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator == null || !vibrator.hasVibrator()) return;
        long[] pattern = SHORT;
        if (key.startsWith("left") || key.endsWith("Left")) pattern = LEFT;
        else if (key.startsWith("right") || key.endsWith("Right")) pattern = RIGHT;
        else if (key.startsWith("around") || key.equals(RouteFollower.WRONG_WAY) || key.equals(RouteFollower.OFF) || key.equals(RouteFollower.LOST) || key.equals(RouteFollower.STOP)) pattern = ATTENTION;
        else if (StepClock.isKey(key)) pattern = STEP;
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
