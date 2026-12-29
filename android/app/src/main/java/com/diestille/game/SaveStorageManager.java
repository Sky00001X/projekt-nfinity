package com.diestille.game;

import android.content.Context;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;

/**
 * Automatisches Speichern und Laden des Spielstands (JSON) im App-Speicher
 * bzw. freigegebenen externen App-Ordner ohne WebView/localStorage.
 */
public final class SaveStorageManager {
    private static final String SAVE_FILE_NAME = "die_stille_autosave.json";
    private static final String BACKUP_FILE_NAME = "die_stille_autosave.bak";
    private final Context context;

    public SaveStorageManager(Context context) {
        this.context = context.getApplicationContext();
    }

    private File resolveSaveDir() {
        File ext = context.getExternalFilesDir("saves");
        if (ext != null && (ext.exists() || ext.mkdirs())) {
            return ext;
        }
        File internal = new File(context.getFilesDir(), "saves");
        if (!internal.exists()) {
            //noinspection ResultOfMethodCallIgnored
            internal.mkdirs();
        }
        return internal;
    }

    public synchronized boolean writeAutoSave(String jsonPayload) {
        if (jsonPayload == null || jsonPayload.isEmpty()) return false;
        try {
            File dir = resolveSaveDir();
            File mainFile = new File(dir, SAVE_FILE_NAME);
            File backupFile = new File(dir, BACKUP_FILE_NAME);
            File tempFile = new File(dir, SAVE_FILE_NAME + ".tmp");

            try (FileOutputStream fos = new FileOutputStream(tempFile, false)) {
                fos.write(jsonPayload.getBytes(StandardCharsets.UTF_8));
                fos.getFD().sync();
            }

            if (mainFile.exists()) {
                if (backupFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    backupFile.delete();
                }
                //noinspection ResultOfMethodCallIgnored
                mainFile.renameTo(backupFile);
            }
            return tempFile.renameTo(mainFile);
        } catch (Exception ignored) {
            return false;
        }
    }

    public synchronized String readAutoSave() {
        File dir = resolveSaveDir();
        String primary = readFile(new File(dir, SAVE_FILE_NAME));
        if (primary != null && !primary.isEmpty()) return primary;
        return readFile(new File(dir, BACKUP_FILE_NAME));
    }

    public synchronized boolean hasSave() {
        File dir = resolveSaveDir();
        File mainFile = new File(dir, SAVE_FILE_NAME);
        return mainFile.exists() && mainFile.length() > 10;
    }

    public synchronized void clearSave() {
        File dir = resolveSaveDir();
        File mainFile = new File(dir, SAVE_FILE_NAME);
        File backupFile = new File(dir, BACKUP_FILE_NAME);
        if (mainFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            mainFile.delete();
        }
        if (backupFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            backupFile.delete();
        }
    }

    private String readFile(File file) {
        if (!file.exists()) return null;
        try (FileInputStream fis = new FileInputStream(file);
             BufferedReader reader = new BufferedReader(new InputStreamReader(fis, StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            String line;
            while ((line = reader.readLine()) != null) {
                sb.append(line);
            }
            return sb.toString();
        } catch (Exception ignored) {
            return null;
        }
    }
}
