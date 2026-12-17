package com.bananasfresh.reparto;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.os.Build;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.messaging.FirebaseMessaging;

/** Puente con la web (src/lib/push/nativo.ts): permiso de notificaciones, token de Firebase y callar el aviso. */
@CapacitorPlugin(
    name = "Avisos",
    permissions = { @Permission(alias = "avisos", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class AvisosPlugin extends Plugin {

    @Override
    public void load() {
        Avisos.crearCanales(getContext());
    }

    private JSObject estadoActual() {
        JSObject r = new JSObject();
        boolean activas = NotificationManagerCompat.from(getContext()).areNotificationsEnabled();
        r.put("permiso", activas ? "granted" : (Build.VERSION.SDK_INT >= 33 && getPermissionState("avisos") == PermissionState.PROMPT ? "prompt" : "denied"));
        return r;
    }

    @PluginMethod
    public void estado(PluginCall call) {
        call.resolve(estadoActual());
    }

    @PluginMethod
    public void pedirPermiso(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("avisos") != PermissionState.GRANTED) {
            requestPermissionForAlias("avisos", call, "trasPermiso");
        } else {
            call.resolve(estadoActual());
        }
    }

    @PermissionCallback
    private void trasPermiso(PluginCall call) {
        call.resolve(estadoActual());
    }

    @PluginMethod
    public void token(PluginCall call) {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(t -> {
            if (!t.isSuccessful() || t.getResult() == null) {
                call.reject("No se pudo obtener el token de avisos");
                return;
            }
            JSObject r = new JSObject();
            r.put("token", t.getResult());
            call.resolve(r);
        });
    }

    /** Quita la notificación de pedido nuevo (y con ella el sonido en bucle). Se llama al abrir la app. */
    @PluginMethod
    public void limpiar(PluginCall call) {
        NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(Avisos.ID_PEDIDO);
        call.resolve();
    }
}
