package com.bananasfresh.reparto;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/**
 * Recibe los avisos de Firebase también con la app cerrada. El servidor manda solo datos (sin bloque
 * «notification»), así que siempre pasan por aquí y la notificación la construye la app:
 * la de pedido nuevo suena con la canción en bucle (FLAG_INSISTENT) hasta que el repartidor la abre.
 */
public class PushServicio extends FirebaseMessagingService {
    /** Si nadie la atiende, deja de sonar a los 3 minutos (el pedido sigue en la app). */
    private static final long TOPE_MS = 3 * 60 * 1000L;

    @Override
    public void onMessageReceived(@NonNull RemoteMessage mensaje) {
        Map<String, String> d = mensaje.getData();
        String tipo = d.get("tipo");
        String titulo = d.containsKey("titulo") ? d.get("titulo") : "banana's Reparto";
        String cuerpo = d.containsKey("cuerpo") ? d.get("cuerpo") : "";
        Avisos.crearCanales(this);
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent abrir = new Intent(this, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("aviso", tipo);
        PendingIntent pi = PendingIntent.getActivity(this, 0, abrir, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        if ("pedido_nuevo".equals(tipo) && MainActivity.enPantalla) {
            // Con la app abierta ya suena el aviso de dentro hasta aceptar: no se duplica.
            return;
        }
        if ("pedido_nuevo".equals(tipo)) {
            Notification n = new NotificationCompat.Builder(this, Avisos.CANAL_PEDIDOS)
                .setSmallIcon(R.drawable.ic_aviso)
                .setColor(0xFFFFC20E)
                .setContentTitle(titulo)
                .setContentText(cuerpo)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setTimeoutAfter(TOPE_MS)
                .setContentIntent(pi)
                .setFullScreenIntent(pi, true)
                .build();
            n.flags |= Notification.FLAG_INSISTENT;
            nm.notify(Avisos.ID_PEDIDO, n);
        } else {
            if ("pedido_quitado".equals(tipo)) nm.cancel(Avisos.ID_PEDIDO);
            Notification n = new NotificationCompat.Builder(this, Avisos.CANAL_GENERAL)
                .setSmallIcon(R.drawable.ic_aviso)
                .setColor(0xFFFFC20E)
                .setContentTitle(titulo)
                .setContentText(cuerpo)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build();
            nm.notify((int) (System.currentTimeMillis() % 100000), n);
        }
    }

    @Override
    public void onNewToken(@NonNull String token) {
        // La app manda el token al servidor cada vez que se abre (AvisosPlugin.token); aquí solo se guarda.
        getSharedPreferences("avisos", MODE_PRIVATE).edit().putString("token", token).apply();
    }
}
