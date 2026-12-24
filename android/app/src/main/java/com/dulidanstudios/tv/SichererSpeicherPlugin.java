package com.dulidanstudios.tv;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Legt kleine Texte AES-GCM-verschlüsselt ab. Der Schlüssel verlässt den Android Keystore nie. */
@CapacitorPlugin(name = "SichererSpeicher")
public class SichererSpeicherPlugin extends Plugin {

    private static final String SCHLUESSEL = "dulidan-tv-konto";
    private static final int IV_LAENGE = 12;

    private SharedPreferences ablage() {
        return getContext().getSharedPreferences("sicherer-speicher", Context.MODE_PRIVATE);
    }

    private SecretKey schluessel() throws GeneralSecurityException, java.io.IOException {
        KeyStore keystore = KeyStore.getInstance("AndroidKeyStore");
        keystore.load(null);
        SecretKey vorhanden = (SecretKey) keystore.getKey(SCHLUESSEL, null);
        if (vorhanden != null) return vorhanden;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(
            new KeyGenParameterSpec.Builder(SCHLUESSEL, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return generator.generateKey();
    }

    @PluginMethod
    public void schreiben(PluginCall call) {
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, schluessel());
            byte[] iv = cipher.getIV();
            byte[] geheim = cipher.doFinal(call.getString("wert", "").getBytes(StandardCharsets.UTF_8));
            byte[] alles = new byte[iv.length + geheim.length];
            System.arraycopy(iv, 0, alles, 0, iv.length);
            System.arraycopy(geheim, 0, alles, iv.length, geheim.length);
            ablage().edit().putString(call.getString("name"), Base64.encodeToString(alles, Base64.NO_WRAP)).apply();
            call.resolve();
        } catch (Exception e) {
            call.reject("Speichern fehlgeschlagen", e);
        }
    }

    @PluginMethod
    public void lesen(PluginCall call) {
        JSObject antwort = new JSObject();
        String name = call.getString("name");
        String text = ablage().getString(name, null);
        antwort.put("wert", JSObject.NULL);
        if (text != null) {
            try {
                byte[] alles = Base64.decode(text, Base64.NO_WRAP);
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.DECRYPT_MODE, schluessel(), new GCMParameterSpec(128, alles, 0, IV_LAENGE));
                byte[] klar = cipher.doFinal(alles, IV_LAENGE, alles.length - IV_LAENGE);
                antwort.put("wert", new String(klar, StandardCharsets.UTF_8));
            } catch (Exception e) {
                // Schlüssel verloren (z. B. nach Geräte-Reset): neu anmelden statt abstürzen.
                ablage().edit().remove(name).apply();
            }
        }
        call.resolve(antwort);
    }

    @PluginMethod
    public void loeschen(PluginCall call) {
        ablage().edit().remove(call.getString("name")).apply();
        call.resolve();
    }
}
