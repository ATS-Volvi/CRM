# Add project specific ProGuard / R8 rules here.
# Keep Capacitor bridge, native plugins, and WebView JS interfaces intact in release builds.

-keep class com.getcapacitor.** { *; }
-keep interface com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
    @android.webkit.JavascriptInterface <methods>;
}

# Preserve our app's MainActivity and bridge entrypoints
-keep class com.nexus.fieldinspector.** { *; }

# Keep Capacitor plugin packages (App, Camera, Geolocation)
-keep class com.capacitorjs.** { *; }

# Preserve source file / line numbers for readable crash stack traces in Play Console
-keepattributes SourceFile,LineNumberTable
-renamesourcefileattribute SourceFile
-keepattributes *Annotation*,Signature,InnerClasses,EnclosingMethod

# Don't warn on optional Play Services / AndroidX references
-dontwarn com.google.android.gms.**
-dontwarn androidx.webkit.**
