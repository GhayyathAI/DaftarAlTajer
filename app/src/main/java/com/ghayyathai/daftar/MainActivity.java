package com.ghayyathai.daftar;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.Manifest;
import android.webkit.WebView;
import android.webkit.WebSettings;
import android.webkit.WebViewClient;
import android.webkit.JavascriptInterface;
import android.content.ClipboardManager;
import android.content.ClipData;
import android.widget.Toast;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends Activity {
    private WebView webView;
    private static final int NOTIFICATION_PERMISSION_REQUEST = 731;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().setStatusBarColor(0xFF103D32);
        getWindow().setNavigationBarColor(0xFF103D32);

        createNotificationChannel();

        webView = new WebView(this);
        webView.setBackgroundColor(0xFFF7F5EF);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setDatabaseEnabled(true);
        settings.setSupportZoom(false);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                if (url != null && (url.startsWith("https://wa.me/") ||
                    url.startsWith("https://api.whatsapp.com/") ||
                    url.startsWith("https://www.whatsapp.com/"))) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                    } catch (Exception e) {
                        view.loadUrl(url);
                    }
                    return true;
                }
                return false;
            }
        });

        setContentView(webView);
        webView.addJavascriptInterface(new DeveloperBridge(), "DaftarDeveloper");
        webView.loadUrl("file:///android_asset/index.html");
        requestNotificationOptIn();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                "daftar_updates", "إشعارات دفتر التاجر",
                NotificationManager.IMPORTANCE_DEFAULT);
            NotificationManager manager = getSystemService(NotificationManager.class);
            manager.createNotificationChannel(channel);
        }
    }

    private void requestNotificationOptIn() {
        SharedPreferences prefs = getSharedPreferences("daftar_notifications", MODE_PRIVATE);
        if (prefs.getBoolean("asked", false)) return;

        new AlertDialog.Builder(this)
            .setTitle("إشعارات دفتر التاجر")
            .setMessage("هل ترغب في استقبال تنبيهات وتحديثات وعروض جديدة من دفتر التاجر؟ يمكنك رفض الإذن ومتابعة استخدام التطبيق بشكل طبيعي.")
            .setPositiveButton("تفعيل الإشعارات", (dialog, which) -> {
                prefs.edit().putBoolean("asked", true).apply();
                if (Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                        != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(
                        new String[]{Manifest.permission.POST_NOTIFICATIONS},
                        NOTIFICATION_PERMISSION_REQUEST);
                } else {
                    subscribeToUpdates();
                }
            })
            .setNegativeButton("ليس الآن", (dialog, which) ->
                prefs.edit().putBoolean("asked", true).apply())
            .show();
    }

    private void subscribeToUpdates() {
        FirebaseMessaging.getInstance().subscribeToTopic("daftar_all_users");
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == NOTIFICATION_PERMISSION_REQUEST &&
            grantResults.length > 0 &&
            grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            subscribeToUpdates();
        }
    }

    // أداة تشخيص مؤقتة للمطور: لا تطبع رمز FCM في السجلات.
    private class DeveloperBridge {
        @JavascriptInterface
        public void revealFcmToken() {
            runOnUiThread(() ->
                FirebaseMessaging.getInstance().getToken()
                    .addOnCompleteListener(task -> {
                        if (!task.isSuccessful() || task.getResult() == null) {
                            Toast.makeText(MainActivity.this,
                                "تعذر الحصول على رمز الإشعارات.",
                                Toast.LENGTH_LONG).show();
                            return;
                        }

                        final String token = task.getResult();

                        new AlertDialog.Builder(MainActivity.this)
                            .setTitle("رمز اختبار هذا الجهاز")
                            .setMessage(token)
                            .setPositiveButton("نسخ الرمز", (dialog, which) -> {
                                ClipboardManager clipboard =
                                    (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                                clipboard.setPrimaryClip(
                                    ClipData.newPlainText("FCM test token", token));
                                Toast.makeText(MainActivity.this,
                                    "تم نسخ الرمز. الصقه في أداة الاختبار.",
                                    Toast.LENGTH_LONG).show();
                            })
                            .setNegativeButton("إغلاق", null)
                            .show();
                    })
            );
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
