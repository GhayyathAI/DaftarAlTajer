package com.ghayyathai.daftar;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.print.PrintManager;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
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
import android.webkit.WebChromeClient;
import android.webkit.JsResult;
import android.webkit.JsPromptResult;
import android.widget.EditText;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import java.io.OutputStream;
import com.google.firebase.messaging.FirebaseMessaging;

public class MainActivity extends Activity {
    private WebView webView;
    private static final int NOTIFICATION_PERMISSION_REQUEST = 731;
    private static final int BACKUP_CREATE_REQUEST = 732;
    private String pendingBackupJson;
    private WebView printWebView;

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
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle("دفتر التاجر")
                    .setMessage(message)
                    .setPositiveButton("حسناً", (dialog, which) -> result.confirm())
                    .setOnCancelListener(dialog -> result.cancel())
                    .show();
                return true;
            }

            @Override
            public boolean onJsConfirm(WebView view, String url, String message, JsResult result) {
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle("دفتر التاجر")
                    .setMessage(message)
                    .setPositiveButton("نعم", (dialog, which) -> result.confirm())
                    .setNegativeButton("إلغاء", (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel())
                    .show();
                return true;
            }

            @Override
            public boolean onJsPrompt(WebView view, String url, String message,
                                      String defaultValue, JsPromptResult result) {
                EditText input = new EditText(MainActivity.this);
                input.setSingleLine(true);
                input.setText(defaultValue == null ? "" : defaultValue);
                input.setSelection(input.getText().length());

                new AlertDialog.Builder(MainActivity.this)
                    .setTitle("دفتر التاجر")
                    .setMessage(message)
                    .setView(input)
                    .setPositiveButton("حفظ", (dialog, which) ->
                        result.confirm(input.getText().toString()))
                    .setNegativeButton("إلغاء", (dialog, which) -> result.cancel())
                    .setOnCancelListener(dialog -> result.cancel())
                    .show();
                return true;
            }
        });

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
        webView.addJavascriptInterface(new BackupBridge(), "DaftarBackup");
        webView.addJavascriptInterface(new PrintBridge(), "DaftarPrint");
        webView.addJavascriptInterface(new ShareBridge(), "DaftarShare");
        webView.loadUrl("file:///android_asset/index.html");
        requestNotificationOptIn();
    }

    private class ShareBridge {
        @JavascriptInterface
        public void shareText(String title, String text) {
            if (text == null || text.isEmpty() || text.length() > 100000) return;
            runOnUiThread(() -> {
                try {
                    Intent send = new Intent(Intent.ACTION_SEND);
                    send.setType("text/plain");
                    send.putExtra(Intent.EXTRA_SUBJECT, title == null ? "دفتر التاجر" : title);
                    send.putExtra(Intent.EXTRA_TEXT, text);
                    startActivity(Intent.createChooser(send, "مشاركة كشف الحساب"));
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "تعذرت مشاركة كشف الحساب", Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    private class PrintBridge {
        @JavascriptInterface
        public void printHtml(String html) {
            if (html == null || html.isEmpty() || html.length() > 1500000) {
                runOnUiThread(() -> Toast.makeText(MainActivity.this,
                    "تعذر تجهيز الفاتورة للطباعة", Toast.LENGTH_LONG).show());
                return;
            }
            runOnUiThread(() -> {
                try {
                    printWebView = new WebView(MainActivity.this);
                    printWebView.getSettings().setJavaScriptEnabled(false);
                    printWebView.setWebViewClient(new WebViewClient() {
                        @Override
                        public void onPageFinished(WebView view, String url) {
                            try {
                                PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                                if (manager == null) throw new IllegalStateException("Print service unavailable");
                                PrintDocumentAdapter adapter = view.createPrintDocumentAdapter("DaftarAlTajer");
                                manager.print("دفتر التاجر", adapter,
                                    new PrintAttributes.Builder()
                                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                        .build());
                            } catch (Exception e) {
                                Toast.makeText(MainActivity.this,
                                    "تعذرت طباعة الفاتورة", Toast.LENGTH_LONG).show();
                            }
                        }
                    });
                    printWebView.loadDataWithBaseURL("file:///android_asset/", html,
                        "text/html", "UTF-8", null);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this,
                        "تعذر فتح نافذة الطباعة", Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    private class BackupBridge {
        @JavascriptInterface
        public void saveBackup(String json) {
            if (json == null || json.isEmpty()) {
                runOnUiThread(() ->
                    Toast.makeText(MainActivity.this,
                        "لا توجد بيانات لحفظها", Toast.LENGTH_LONG).show());
                return;
            }

            pendingBackupJson = json;
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("application/json");
                    intent.putExtra(Intent.EXTRA_TITLE,
                        "DaftarAlTajer-Backup-" + System.currentTimeMillis() + ".json");
                    startActivityForResult(intent, BACKUP_CREATE_REQUEST);
                } catch (Exception e) {
                    pendingBackupJson = null;
                    Toast.makeText(MainActivity.this,
                        "تعذر فتح نافذة حفظ النسخة الاحتياطية",
                        Toast.LENGTH_LONG).show();
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);

        if (requestCode != BACKUP_CREATE_REQUEST) return;

        if (resultCode != RESULT_OK || data == null || data.getData() == null) {
            pendingBackupJson = null;
            Toast.makeText(this, "تم إلغاء حفظ النسخة الاحتياطية",
                Toast.LENGTH_SHORT).show();
            return;
        }

        if (pendingBackupJson == null) {
            Toast.makeText(this, "لا توجد بيانات جاهزة للحفظ",
                Toast.LENGTH_LONG).show();
            return;
        }

        try (OutputStream output = getContentResolver()
                .openOutputStream(data.getData(), "wt")) {
            if (output == null) throw new java.io.IOException("Output stream unavailable");
            output.write(pendingBackupJson.getBytes("UTF-8"));
            output.flush();
            pendingBackupJson = null;
            Toast.makeText(this, "تم حفظ النسخة الاحتياطية بنجاح",
                Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            pendingBackupJson = null;
            Toast.makeText(this, "تعذر حفظ النسخة الاحتياطية",
                Toast.LENGTH_LONG).show();
        }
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

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }
}
