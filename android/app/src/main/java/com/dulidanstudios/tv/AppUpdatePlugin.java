package com.dulidanstudios.tv;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Lädt eine neue APK von den GitHub-Releases dieser App und öffnet den Android-Installer.
 * Android prüft dabei selbst, dass sie mit demselben Schlüssel signiert ist wie die installierte App.
 */
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {

    private static final String ERLAUBT = "https://github.com/short1106/DTV/releases/download/";

    @PluginMethod
    public void installiere(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith(ERLAUBT)) {
            call.reject("Unerlaubte Adresse");
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !getContext().getPackageManager().canRequestPackageInstalls()) {
            oeffneErlaubnis();
            antworte(call, "erlaubnisFehlt");
            return;
        }
        new Thread(() -> {
            try {
                File apk = lade(url);
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
                Intent intent = new Intent(Intent.ACTION_VIEW)
                    .setDataAndType(uri, "application/vnd.android.package-archive")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
                antworte(call, "gestartet");
            } catch (IOException | ActivityNotFoundException e) {
                call.reject("Update fehlgeschlagen", e);
            }
        }).start();
    }

    private void antworte(PluginCall call, String ergebnis) {
        JSObject antwort = new JSObject();
        antwort.put("ergebnis", ergebnis);
        call.resolve(antwort);
    }

    private void oeffneErlaubnis() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            getActivity().startActivity(
                new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()))
            );
        } catch (ActivityNotFoundException e) {
            // Manche Fire-TV-Versionen kennen diese Seite nicht. Die App erklärt dann den Weg von Hand.
        }
    }

    private File lade(String url) throws IOException {
        File ordner = new File(getContext().getCacheDir(), "update");
        if (!ordner.isDirectory() && !ordner.mkdirs()) throw new IOException("Kein Platz für das Update");
        File apk = new File(ordner, "dulidan-tv.apk");
        HttpURLConnection verbindung = (HttpURLConnection) new URL(url).openConnection();
        verbindung.setConnectTimeout(15000);
        verbindung.setReadTimeout(30000);
        try {
            if (verbindung.getResponseCode() != 200) throw new IOException("Status " + verbindung.getResponseCode());
            long gesamt = verbindung.getContentLength();
            try (InputStream ein = verbindung.getInputStream(); OutputStream aus = new FileOutputStream(apk)) {
                byte[] puffer = new byte[65536];
                long geladen = 0;
                int gemeldet = -1;
                for (int n = ein.read(puffer); n > 0; n = ein.read(puffer)) {
                    aus.write(puffer, 0, n);
                    geladen += n;
                    int prozent = gesamt > 0 ? (int) ((geladen * 100) / gesamt) : 0;
                    if (prozent == gemeldet) continue;
                    gemeldet = prozent;
                    JSObject daten = new JSObject();
                    daten.put("prozent", prozent);
                    notifyListeners("fortschritt", daten);
                }
                if (gesamt > 0 && geladen != gesamt) throw new IOException("Download unvollständig");
            }
        } finally {
            verbindung.disconnect();
        }
        return apk;
    }
}
