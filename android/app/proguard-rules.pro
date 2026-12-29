# Keep JNI bridge and native engine classes intact for R8/ProGuard release builds
-keep class com.diestille.game.NativeBridge {
    native <methods>;
    public static <methods>;
}
-keep class com.diestille.game.DeviceProfile { *; }
-keep class com.diestille.game.SaveStorageManager { *; }
-keep class com.diestille.game.MainActivity { *; }
-keepclasseswithmembernames class * {
    native <methods>;
}
