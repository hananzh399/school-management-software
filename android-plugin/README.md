# SoftSchoolWhatsApp — send images straight to WhatsApp (Android app)

Without this plugin the app still shares images, but through the Android share sheet (you tap WhatsApp in the list).
With it, the Share button on vouchers, admission forms, student records, certificates, reports etc. opens WhatsApp
directly with the picture attached. Nothing is saved to the phone.

## 1. Copy the plugin
Copy `SoftSchoolWhatsAppPlugin.java` into your Android project, next to `MainActivity.java`:

    android/app/src/main/java/com/hananzh/school/SoftSchoolWhatsAppPlugin.java

(`com.hananzh.school` is the appId from capacitor.config.json. If your MainActivity is in another package,
change the `package` line at the top of the plugin file to match.)

## 2. Register it
Open `MainActivity.java` and add ONE line at the start of `onCreate`, before `super.onCreate(...)`.
Keep everything else that is already in the file (for example the SoftSchoolBars code):

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SoftSchoolWhatsAppPlugin.class);   // <-- add this line
        super.onCreate(savedInstanceState);
        ...existing code stays...
    }

If your MainActivity has no `onCreate`, it should look like this:

    package com.hananzh.school;

    import android.os.Bundle;
    import com.getcapacitor.BridgeActivity;

    public class MainActivity extends BridgeActivity {
        @Override
        public void onCreate(Bundle savedInstanceState) {
            registerPlugin(SoftSchoolWhatsAppPlugin.class);
            super.onCreate(savedInstanceState);
        }
    }

## 3. Build
    npm install
    npx cap sync android
    (Android Studio) Build > Build APK(s), then reinstall.

Nothing else is needed: the app's FileProvider and cache folder from the Capacitor template are reused.
