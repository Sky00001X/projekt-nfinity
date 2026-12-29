package com.diestille.game;

import android.app.ActivityManager;
import android.content.Context;
import android.os.Build;
import java.util.Locale;

/**
 * Erkennt das Geraet und prueft die 4-GB-RAM-Grenze.
 * Ausnahme: ZTE Blade A73 wird ausdruecklich freigeschaltet und erhaelt ein
 * speziell abgestimmtes Ruckelfrei-Profil (niedrigere Render-Skalierung,
 * deaktivierte Schattenpaesse, adaptives Frame-Pacing, reduzierte Partikel).
 */
public final class DeviceProfile {
    public static final long MIN_RAM_BYTES = 4L * 1024L * 1024L * 1024L; // 4 GB
    // Sicherheitsmarge fuer Kernel-Reservierung (~3.55 GB real meldet Android bei 4-GB-Geraeten)
    public static final long EFFECTIVE_4GB_THRESHOLD = 3_550L * 1024L * 1024L;

    public final boolean isZteBladeA73;
    public final boolean isAllowed;
    public final long totalRamBytes;
    public final float renderScale;
    public final int targetFps;
    public final boolean enableShadows;
    public final int maxParticles;
    public final String profileName;

    private DeviceProfile(
            boolean isZteBladeA73,
            boolean isAllowed,
            long totalRamBytes,
            float renderScale,
            int targetFps,
            boolean enableShadows,
            int maxParticles,
            String profileName
    ) {
        this.isZteBladeA73 = isZteBladeA73;
        this.isAllowed = isAllowed;
        this.totalRamBytes = totalRamBytes;
        this.renderScale = renderScale;
        this.targetFps = targetFps;
        this.enableShadows = enableShadows;
        this.maxParticles = maxParticles;
        this.profileName = profileName;
    }

    public static DeviceProfile evaluate(Context context) {
        ActivityManager am = (ActivityManager) context.getSystemService(Context.ACTIVITY_SERVICE);
        ActivityManager.MemoryInfo info = new ActivityManager.MemoryInfo();
        long totalRam = 0L;
        if (am != null) {
            am.getMemoryInfo(info);
            totalRam = info.totalMem;
        }

        String manufacturer = (Build.MANUFACTURER == null ? "" : Build.MANUFACTURER).toLowerCase(Locale.ROOT);
        String model = (Build.MODEL == null ? "" : Build.MODEL).toLowerCase(Locale.ROOT);
        String product = (Build.PRODUCT == null ? "" : Build.PRODUCT).toLowerCase(Locale.ROOT);
        String device = (Build.DEVICE == null ? "" : Build.DEVICE).toLowerCase(Locale.ROOT);

        boolean matchesZte = manufacturer.contains("zte") || model.contains("zte") || product.contains("zte");
        boolean matchesA73 = model.contains("blade a73")
                || model.contains("a73")
                || product.contains("a73")
                || device.contains("a73");

        boolean isBladeA73 = matchesZte && matchesA73;

        if (isBladeA73) {
            // Ausnahmegeraet: ZTE Blade A73 – maximales Fluss-Profil ohne Ruckler
            return new DeviceProfile(
                    true,
                    true,
                    totalRam,
                    0.68f,
                    60,
                    false,
                    48,
                    "ZTE_BLADE_A73_ULTRA_SMOOTH"
            );
        }

        boolean meets4Gb = totalRam >= EFFECTIVE_4GB_THRESHOLD;
        if (!meets4Gb) {
            return new DeviceProfile(
                    false,
                    false,
                    totalRam,
                    0.75f,
                    30,
                    false,
                    40,
                    "UNSUPPORTED_LOW_RAM"
            );
        }

        boolean highEnd = totalRam >= 6L * 1024L * 1024L * 1024L;
        return new DeviceProfile(
                false,
                true,
                totalRam,
                highEnd ? 1.0f : 0.85f,
                60,
                highEnd,
                highEnd ? 180 : 110,
                highEnd ? "HIGH_QUALITY_6GB_PLUS" : "BALANCED_4GB"
        );
    }

    public String getRamGbFormatted() {
        double gb = totalRamBytes / (1024.0 * 1024.0 * 1024.0);
        return String.format(Locale.GERMAN, "%.1f GB", gb);
    }
}
