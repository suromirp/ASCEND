package app.ascend.training;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothGatt;
import android.bluetooth.BluetoothGattCallback;
import android.bluetooth.BluetoothGattCharacteristic;
import android.bluetooth.BluetoothGattDescriptor;
import android.bluetooth.BluetoothGattService;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothProfile;
import android.bluetooth.le.BluetoothLeScanner;
import android.bluetooth.le.ScanCallback;
import android.bluetooth.le.ScanFilter;
import android.bluetooth.le.ScanResult;
import android.bluetooth.le.ScanSettings;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelUuid;
import android.os.SystemClock;

import androidx.core.content.ContextCompat;

import java.util.ArrayDeque;
import java.util.Collections;
import java.util.Deque;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

// Reads the heart rate of a chest strap over Bluetooth, for as long as somebody wants it, and connects again by itself
// after a drop. It works for every strap with the standard heart rate service. The heart rate stays in memory, except in the
// test mode of a guided run (HeartLog); which strap is yours is kept on this phone. Everything here runs on the main thread, except bpmNow.
@SuppressLint("MissingPermission") // Every way in goes through guarded(), which checks first and catches a refusal.
final class HeartStrap {
    static final class State {
        /** "none" (no strap chosen or nobody wants it), "permission", "bluetooth", "searching" or "on". */
        String phase = "none";
        /** Only when it is from now; 0 otherwise. */
        int bpm;
        /** The strap says that it does not feel skin; the number beside it can be an old one. */
        boolean loose;
        /** There was a heart rate before, and the strap is being searched again. */
        boolean lost;
    }

    interface Listener { void onState(State state); }

    interface Finder {
        void onFound(String address, String name, int rssi);
        /** `why` is null after a full search, otherwise "permission", "bluetooth" or "failed". */
        void onEnd(String why);
    }

    interface Needed { boolean now(); }

    private static final UUID HEART = UUID.fromString("0000180d-0000-1000-8000-00805f9b34fb");
    private static final UUID MEASUREMENT = UUID.fromString("00002a37-0000-1000-8000-00805f9b34fb");
    private static final UUID NOTICES = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");
    private static final long SEEK_MS = 12_000;
    private static final long FIND_MS = 25_000;
    private static final long CONNECT_MS = 15_000;
    private static final long PROBE_MS = 5000;
    private static final long TICK_MS = 1000;
    private static final int UNKNOWN_RSSI = -127;
    // A strap that stays away is searched calmly: the same radio carries the cues of a run to your earbuds.
    private static final int CALM_AFTER = 3;

    private static HeartStrap one;
    private static volatile int lastBpm;
    private static volatile long lastBpmMs;

    static HeartStrap of(Context context) {
        if (one == null) one = new HeartStrap(context.getApplicationContext());
        return one;
    }

    /** The heart rate of now, or 0. */
    static int bpmNow() { return StrapTiming.isFresh(lastBpmMs, SystemClock.elapsedRealtime()) ? lastBpm : 0; }

    private final Context context;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private final SharedPreferences kept;
    private final BluetoothManager manager;
    private final StrapTiming timing = new StrapTiming();

    private Object owner;
    private Listener listener;
    private Needed needed = () -> false;
    private boolean wanted;
    private State state = new State();

    private BluetoothGatt gatt;
    private ScanCallback scan;
    private Finder finder;
    private final Set<String> offered = new HashSet<>();
    private final Deque<BluetoothDevice> toProbe = new ArrayDeque<>();
    private BluetoothGatt probe;
    private int failures;
    private boolean had;
    private boolean loose;
    /** The last message of the strap, or the moment it was asked to send them. */
    private long heardMs;

    // The cues of a run live in the same app: whatever goes wrong here may cost the heart rate, never the run.
    private final Runnable step = () -> guarded(this::step);
    private final Runnable tick = () -> guarded(this::tick);
    private final Runnable again = () -> guarded(this::retry);
    private final Runnable findOver = () -> guarded(() -> endFind(null));
    private final Runnable nextProbe = () -> guarded(this::probeNext);

    private HeartStrap(Context context) {
        this.context = context;
        kept = context.getSharedPreferences("heart-strap", Context.MODE_PRIVATE);
        manager = (BluetoothManager) context.getSystemService(Context.BLUETOOTH_SERVICE);
        // Exported because Bluetooth does not always run as the system itself. Only the system may send this message.
        ContextCompat.registerReceiver(context, new BroadcastReceiver() {
            @Override
            public void onReceive(Context c, Intent intent) { guarded(() -> radioChanged()); }
        }, new IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED), ContextCompat.RECEIVER_EXPORTED);
    }

    // Who listens, and until when a connection may stay. A new screen may be there before the old one is gone.
    void attach(Object owner, Listener listener, Needed needed) {
        this.owner = owner;
        this.listener = listener;
        this.needed = needed;
    }

    void detach(Object owner, Needed after) {
        if (this.owner != owner) return;
        this.owner = null;
        listener = null;
        needed = after;
        endFind(null);
    }

    State state() {
        // Between two ticks, or after the phone slept, the number may have become an old one.
        if (bpmNow() == 0) state.bpm = 0;
        return state;
    }

    boolean hasRadio() { return adapter() != null && context.getPackageManager().hasSystemFeature(PackageManager.FEATURE_BLUETOOTH_LE); }

    boolean isRadioOn() { return adapter() != null && adapter().isEnabled(); }

    /** Android 12 has permissions of its own for this; before that, searching needs the precise place. */
    static boolean ownPermissions() { return Build.VERSION.SDK_INT >= Build.VERSION_CODES.S; }

    boolean mayUse() {
        return ownPermissions()
            ? has(Manifest.permission.BLUETOOTH_SCAN) && has(Manifest.permission.BLUETOOTH_CONNECT)
            : has(Manifest.permission.ACCESS_FINE_LOCATION);
    }

    /** Null when no strap was chosen. */
    String name() { return address() == null ? null : kept.getString("name", ""); }

    void pair(String address, String name) {
        endFind(null);
        letGo();
        kept.edit().putString("address", address).putString("name", name == null ? "" : name).apply();
        fresh();
        step();
    }

    void forget() {
        kept.edit().clear().apply();
        letGo();
        fresh();
        show("none");
    }

    /** Somebody wants the heart rate. Harmless when it is there already. */
    void start() {
        wanted = true;
        if (gatt == null && scan == null) step();
    }

    void stop() {
        wanted = false;
        letGo();
        fresh();
        show("none");
    }

    /** The radio is back, or a permission was given. */
    void wake() {
        if (wanted && gatt == null && scan == null) {
            failures = 0;
            step();
        }
    }

    /** The screen is back: looks at once, but a strap that was away stays searched calmly. */
    void look() {
        if (wanted && gatt == null && scan == null) step();
    }

    private String address() { return kept.getString("address", null); }

    private boolean has(String permission) { return ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED; }

    private BluetoothAdapter adapter() { return manager == null ? null : manager.getAdapter(); }

    private void fresh() {
        failures = 0;
        had = false;
        loose = false;
        lastBpmMs = 0;
    }

    // One attempt: a strap that another app on this phone already holds does not always call out any more, so look there
    // first. Otherwise search and connect to what the search gives: an address alone is not enough for every strap.
    private void step() {
        handler.removeCallbacks(step);
        if (!wanted || finder != null || gatt != null || scan != null || !needed.now()) return;
        if (address() == null) show("none");
        else if (!mayUse()) show("permission");
        else if (!isRadioOn()) show("bluetooth");
        else {
            show("searching");
            handler.removeCallbacks(tick);
            handler.postDelayed(tick, TICK_MS);
            if (!guarded(this::seek)) retry();
        }
    }

    private void seek() {
        for (BluetoothDevice device : manager.getConnectedDevices(BluetoothProfile.GATT)) {
            // Every second time by searching, for when that connection is only a memory of the phone.
            if (device.getAddress().equals(address()) && failures % 2 == 0) {
                connect(device);
                return;
            }
        }
        search(result -> {
            if (gatt != null || !result.getDevice().getAddress().equals(address())) return;
            endSearch();
            handler.removeCallbacks(again);
            if (!guarded(() -> connect(result.getDevice()))) retry();
        }, this::retry, () -> handler.postDelayed(again, SEEK_MS));
    }

    private void connect(BluetoothDevice device) {
        gatt = device.connectGatt(context, false, reader, BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_1M_MASK, handler);
        heardMs = 0;
        if (gatt == null) retry();
        else handler.postDelayed(again, CONNECT_MS);
    }

    private final BluetoothGattCallback reader = new BluetoothGattCallback() {
        @Override
        public void onConnectionStateChange(BluetoothGatt from, int status, int now) {
            if (isOld(from)) return;
            if (status != BluetoothGatt.GATT_SUCCESS || now == BluetoothProfile.STATE_DISCONNECTED) again.run();
            else if (now == BluetoothProfile.STATE_CONNECTED && !guarded(() -> { if (!from.discoverServices()) retry(); })) retry();
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt from, int status) {
            if (isOld(from)) return;
            if (status != BluetoothGatt.GATT_SUCCESS || !guarded(() -> { if (!listenTo(from)) retry(); })) retry();
        }

        @Override
        public void onDescriptorWrite(BluetoothGatt from, BluetoothGattDescriptor descriptor, int status) {
            if (isOld(from)) return;
            if (status != BluetoothGatt.GATT_SUCCESS) {
                retry();
                return;
            }
            handler.removeCallbacks(again);
            heardMs = SystemClock.elapsedRealtime();
        }

        @Override
        public void onCharacteristicChanged(BluetoothGatt from, BluetoothGattCharacteristic part, byte[] value) { guarded(() -> heard(from, part, value)); }

        // Android 12 and older.
        @Override
        @SuppressWarnings("deprecation")
        public void onCharacteristicChanged(BluetoothGatt from, BluetoothGattCharacteristic part) { guarded(() -> heard(from, part, part.getValue())); }

        private boolean isOld(BluetoothGatt from) {
            if (from == gatt) return false;
            close(from);
            return true;
        }
    };

    @SuppressWarnings("deprecation")
    private static boolean listenTo(BluetoothGatt from) {
        BluetoothGattService service = from.getService(HEART);
        BluetoothGattCharacteristic part = service == null ? null : service.getCharacteristic(MEASUREMENT);
        BluetoothGattDescriptor notices = part == null ? null : part.getDescriptor(NOTICES);
        if (notices == null || !from.setCharacteristicNotification(part, true)) return false;
        byte[] on = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) return from.writeDescriptor(notices, on) == 0;
        notices.setValue(on);
        return from.writeDescriptor(notices);
    }

    private void heard(BluetoothGatt from, BluetoothGattCharacteristic part, byte[] value) {
        if (from != gatt || !MEASUREMENT.equals(part.getUuid())) return;
        HeartReading reading = HeartReading.of(value);
        if (reading == null) return;
        long now = SystemClock.elapsedRealtime();
        handler.removeCallbacks(again);
        heardMs = now;
        failures = 0;
        loose = !reading.worn;
        // Shown beside the number and not instead of it: some straps say this while they are worn well.
        if (reading.bpm > 0) {
            had = true;
            lastBpm = reading.bpm;
            lastBpmMs = now;
        } else lastBpmMs = 0;
        show("on");
        if (RouteCueService.isRunning()) HeartLog.heard(now, reading);
    }

    private void tick() {
        handler.removeCallbacks(tick);
        if (!wanted) return;
        // First, so that a fault below does not end it.
        handler.postDelayed(tick, TICK_MS);
        if (!needed.now()) {
            // Nobody looks and nothing runs: free the strap. look() starts it again.
            letGo();
            fresh();
            show("searching");
            return;
        }
        long now = SystemClock.elapsedRealtime();
        if (gatt != null && heardMs > 0) {
            if (now - heardMs > StrapTiming.SILENT_MS) {
                retry();
                return;
            }
            // An old number goes from the screen by itself.
            if (state.bpm > 0 && bpmNow() == 0) show("on");
        }
    }

    private void retry() {
        letGo();
        if (!wanted) return;
        lastBpmMs = 0;
        loose = false;
        failures++;
        show(!mayUse() ? "permission" : !isRadioOn() ? "bluetooth" : "searching");
        handler.postDelayed(tick, TICK_MS);
        handler.postDelayed(step, StrapTiming.waitMs(failures));
    }

    // Everything that hangs on the connection; what is wanted and which strap stay.
    private void letGo() {
        handler.removeCallbacks(step);
        handler.removeCallbacks(tick);
        handler.removeCallbacks(again);
        if (finder == null) endSearch();
        BluetoothGatt old = gatt;
        gatt = null;
        if (old != null) close(old);
    }

    private static void close(BluetoothGatt old) {
        try {
            old.disconnect();
            old.close();
        } catch (RuntimeException e) {
            // The permission or the radio is gone, and the connection with it.
        }
    }

    private void radioChanged() {
        if (isRadioOn()) {
            wake();
            return;
        }
        if (finder != null) endFind("bluetooth");
        if (!wanted) return;
        letGo();
        lastBpmMs = 0;
        if (address() != null) show("bluetooth");
    }

    private void show(String phase) {
        State next = new State();
        next.phase = phase;
        next.bpm = phase.equals("on") ? bpmNow() : 0;
        next.loose = phase.equals("on") && loose;
        next.lost = phase.equals("searching") && had;
        state = next;
        if (listener != null) guarded(() -> listener.onState(next));
        // After the finish the strap is let go, which is no drop-out.
        if (RouteCueService.isRunning()) HeartLog.phase(SystemClock.elapsedRealtime(), phase);
    }

    // --- Finding a strap to choose -------------------------------------------------------------------------------------

    void find(Finder next) {
        endFind(null);
        letGo();
        if (!mayUse() || !isRadioOn()) {
            next.onEnd(mayUse() ? "bluetooth" : "permission");
            return;
        }
        finder = next;
        offered.clear();
        boolean good = guarded(() -> {
            search(result -> {
                String name = result.getScanRecord() == null ? null : result.getScanRecord().getDeviceName();
                offer(result.getDevice(), name, result.getRssi());
            }, () -> endFind("failed"), () -> handler.postDelayed(findOver, FIND_MS));
            // What another app on this phone holds, such as that of the maker, may no longer call out: ask it itself.
            toProbe.addAll(manager.getConnectedDevices(BluetoothProfile.GATT));
        });
        if (good) probeNext();
        else endFind("failed");
    }

    void endFind(String why) {
        Finder old = finder;
        if (old == null) return;
        finder = null;
        handler.removeCallbacks(findOver);
        toProbe.clear();
        endProbe();
        endSearch();
        old.onEnd(why);
        // A strap that was chosen before goes on.
        step();
    }

    private void offer(BluetoothDevice device, String name, int rssi) {
        if (finder == null) return;
        offered.add(device.getAddress());
        String known = name != null ? name : device.getName();
        finder.onFound(device.getAddress(), known == null ? "" : known, rssi);
    }

    private void probeNext() {
        endProbe();
        if (finder == null) return;
        BluetoothDevice device = toProbe.poll();
        if (device == null) return;
        if (offered.contains(device.getAddress())) {
            probeNext();
            return;
        }
        handler.postDelayed(nextProbe, PROBE_MS);
        if (!guarded(() -> probe = device.connectGatt(context, false, prober, BluetoothDevice.TRANSPORT_LE, BluetoothDevice.PHY_LE_1M_MASK, handler))) probeNext();
    }

    private void endProbe() {
        handler.removeCallbacks(nextProbe);
        BluetoothGatt old = probe;
        probe = null;
        if (old != null) close(old);
    }

    private final BluetoothGattCallback prober = new BluetoothGattCallback() {
        @Override
        public void onConnectionStateChange(BluetoothGatt from, int status, int now) {
            if (from != probe) close(from);
            else if (status != BluetoothGatt.GATT_SUCCESS || now != BluetoothProfile.STATE_CONNECTED || !guarded(from::discoverServices)) probeNext();
        }

        @Override
        public void onServicesDiscovered(BluetoothGatt from, int status) {
            if (from != probe) return;
            if (from.getService(HEART) != null) guarded(() -> offer(from.getDevice(), null, UNKNOWN_RSSI));
            probeNext();
        }
    };

    // --- Searching -----------------------------------------------------------------------------------------------------

    private interface OnResult { void on(ScanResult result); }

    // Only straps that name the heart rate service: that also keeps a search going with the screen off.
    private void search(OnResult found, Runnable failed, Runnable started) {
        endSearch();
        ScanCallback mine = new ScanCallback() {
            @Override
            public void onScanResult(int type, ScanResult result) {
                if (scan == this) guarded(() -> found.on(result));
            }

            @Override
            public void onBatchScanResults(List<ScanResult> results) {
                for (ScanResult result : results) onScanResult(0, result);
            }

            @Override
            public void onScanFailed(int error) {
                if (scan != this) return;
                scan = null;
                guarded(failed);
            }
        };
        scan = mine;
        long now = SystemClock.elapsedRealtime();
        handler.postDelayed(() -> guarded(() -> {
            if (scan != mine) return;
            BluetoothLeScanner scanner = isRadioOn() ? adapter().getBluetoothLeScanner() : null;
            boolean good = scanner != null && guarded(() -> scanner.startScan(
                Collections.singletonList(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(HEART)).build()),
                new ScanSettings.Builder().setScanMode(finder != null || failures < CALM_AFTER ? ScanSettings.SCAN_MODE_LOW_LATENCY : ScanSettings.SCAN_MODE_BALANCED).build(), mine));
            timing.searched(SystemClock.elapsedRealtime());
            if (good) started.run();
            else {
                scan = null;
                failed.run();
            }
        }), timing.searchWaitMs(now));
    }

    private void endSearch() {
        ScanCallback old = scan;
        scan = null;
        if (old == null) return;
        guarded(() -> {
            BluetoothLeScanner scanner = isRadioOn() ? adapter().getBluetoothLeScanner() : null;
            if (scanner != null) scanner.stopScan(old);
        });
    }

    /**
     * False when the phone refused: the permission went, or the radio did, between the check and here. Every fault counts,
     * because one that gets out stops the whole app, and with it the cues of a run.
     */
    static boolean guarded(Runnable work) {
        try {
            work.run();
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }
}
