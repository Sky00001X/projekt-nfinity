# Die Stille — Native Android APK (GitHub Actions)

Dieses Verzeichnis enthält das **native Android-Projekt (Kotlin + Java + C++17 / OpenGL ES 3.0)** ohne WebView.

## So bekommst du deine fertige `.apk`-Datei in 3 Schritten

1. **Auf GitHub hochladen**: Klicke im Chat auf den GitHub-Button und verbinde/synchronisiere dieses Projekt mit einem neuen GitHub-Repository.
2. **GitHub Actions läuft automatisch**: Sobald der Code auf `main` oder `master` liegt, startet der Workflow **„Build Native Android APK“** automatisch (oder manuell unter dem Reiter **Actions → Build Native Android APK → Run workflow**).
3. **APK herunterladen**: Nach ca. 3–5 Minuten findest du im abgeschlossenen Lauf unter **Artifacts** das Paket **`die-stille-native-debug-apk`** (`app-debug.apk`).

## Enthaltene Geräte-Optimierungen
- **Querformat-Sperre**: `sensorLandscape` mit Vollbild-Immersive-Modus.
- **4-GB-RAM-Grenze** mit ausdrücklicher **Ausnahme für das ZTE Blade A73** (angepasste Skalierung `0.68`, 60 FPS, ohne Schattenpässe).
- **Automatisches Speichern** über `SaveStorageManager.java` (alle 15 Sekunden und beim Pausieren).
