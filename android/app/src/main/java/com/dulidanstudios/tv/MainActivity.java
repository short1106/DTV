package com.dulidanstudios.tv;

import android.os.Bundle;
import android.view.KeyEvent;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SichererSpeicherPlugin.class);
        registerPlugin(AppUpdatePlugin.class);
        super.onCreate(savedInstanceState);
        // Ohne Touch bekommt die WebView den Fokus sonst erst nach dem ersten Tastendruck.
        getBridge().getWebView().requestFocus();
    }

    /** Die WebView reicht die Menütaste der Fernbedienung nicht zuverlässig an JavaScript weiter. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode() == KeyEvent.KEYCODE_MENU) {
            if (event.getAction() == KeyEvent.ACTION_UP) getBridge().triggerWindowJSEvent("dulidan:menue");
            return true;
        }
        return super.dispatchKeyEvent(event);
    }
}
