package com.bananasfresh.reparto;

import android.app.NotificationManager;
import android.content.Context;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** true con la app en pantalla: entonces el aviso de pedido nuevo lo hace la propia app, no la notificación. */
    static volatile boolean enPantalla = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AvisosPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        Avisos.crearCanales(this);
    }

    @Override
    public void onResume() {
        super.onResume();
        enPantalla = true;
        // Al abrir la app, calla el aviso de pedido nuevo: dentro suena el aviso de la propia app hasta aceptar.
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(Avisos.ID_PEDIDO);
    }

    @Override
    public void onPause() {
        enPantalla = false;
        super.onPause();
    }
}
