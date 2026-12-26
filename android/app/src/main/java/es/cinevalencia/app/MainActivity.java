package es.cinevalencia.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Mientras carga la página se ve este fondo: claro u oscuro, como el móvil
        getBridge().getWebView().setBackgroundColor(getColor(R.color.fondo_app));
    }
}
